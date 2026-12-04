import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { 
  MapPin, 
  Navigation, 
  AlertCircle, 
  X, 
  User, 
  Phone, 
  RefreshCw, 
  Radio, 
  Compass,
  ArrowLeft,
  Info,
  Crosshair,
  WifiOff,
  LocateOff
} from 'lucide-react';
import { APIProvider, Map, AdvancedMarker, Pin } from '@vis.gl/react-google-maps';
import { VehicleCategory, RideBooking, RideFareEstimate } from '../types';
import { GoogleMapPinPicker, PinLocationResult } from './RealGoogleMapPinPicker';
import { GoogleMapsRoutePolyline } from './GoogleMapsRoutePolyline';
import { AnimatedDriverMarker } from './AnimatedDriverMarker';
import { RideVehicleIcon, canonicalizeVehicleCategory, getVehicleCategoryMeta } from './RideVehicleIcon';
import { getSupabaseClient } from '../utils/supabaseClient';

interface RideBookingViewProps {
  onBack?: () => void;
}

export const RideBookingView: React.FC<RideBookingViewProps> = ({ onBack }) => {
  const { 
    currentUser, 
    location, 
    setActiveView, 
    formatPrice,
    globalCurrency 
  } = useApp();

  // Location inputs
  const [pickupAddress, setPickupAddress] = useState<string>(
    location.formattedAddress || (location.city ? `${location.city}${location.country ? `, ${location.country}` : ''}` : '')
  );
  const [pickupLat, setPickupLat] = useState<number | null>(location.latitude ?? null);
  const [pickupLng, setPickupLng] = useState<number | null>(location.longitude ?? null);

  const [dropoffAddress, setDropoffAddress] = useState<string>('');
  const [dropoffLat, setDropoffLat] = useState<number | null>(null);
  const [dropoffLng, setDropoffLng] = useState<number | null>(null);

  // Map picker modal state
  const [activePickerTarget, setActivePickerTarget] = useState<'pickup' | 'dropoff' | null>(null);

  // Fare estimation & category selection
  const [estimates, setEstimates] = useState<RideFareEstimate[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<VehicleCategory>('tuktuk');
  const [isEstimating, setIsEstimating] = useState<boolean>(false);
  const [estimateDistanceKm, setEstimateDistanceKm] = useState<number>(0);
  const [estimateDurationMins, setEstimateDurationMins] = useState<number>(0);
  const [estimateError, setEstimateError] = useState<string | null>(null);

  // Active ride state
  const [activeRide, setActiveRide] = useState<RideBooking | null>(null);
  const [isRequesting, setIsRequesting] = useState<boolean>(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  // Cancellation modal
  const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false);
  const [cancelReason, setCancelReason] = useState<string>('Change of plans');
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Past ride history tab
  const [activeTab, setActiveTab] = useState<'book' | 'history'>('book');
  const [rideHistory, setRideHistory] = useState<RideBooking[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Google Maps API Key & Map ID (DEMO_MAP_ID required when Cloud Map ID absent for AdvancedMarkerElement)
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '') as string;
  const mapsMapId = ((import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || '') as string).trim() || 'DEMO_MAP_ID';

  // Live map interaction & route ETA state
  const [liveRouteInfo, setLiveRouteInfo] = useState<{ distanceKm: number; durationMins: number; provider?: string } | null>(null);
  const [recenterSignal, setRecenterSignal] = useState<number>(0);
  const [isDriverCardOpen, setIsDriverCardOpen] = useState<boolean>(false);
  const [isOnlineNetwork, setIsOnlineNetwork] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const trackedRideIdRef = useRef<string | null>(
    typeof window !== 'undefined' ? window.localStorage.getItem('findora_last_active_ride_id') : null
  );
  const activeRideRef = useRef<RideBooking | null>(null);
  activeRideRef.current = activeRide;

  const persistTrackedRideId = useCallback((id: string | null) => {
    trackedRideIdRef.current = id;
    if (typeof window === 'undefined') return;
    if (id) {
      window.localStorage.setItem('findora_last_active_ride_id', id);
    } else {
      window.localStorage.removeItem('findora_last_active_ride_id');
    }
  }, []);

  const getBearerToken = useCallback(async (): Promise<string | null> => {
    const client = getSupabaseClient();
    if (!client) return null;
    const { data } = await client.auth.getSession();
    return data.session?.access_token || null;
  }, []);

  // Customer live GPS sharing state (strictly permission-gated & only active during trip)
  const [isSharingLiveLocation, setIsSharingLiveLocation] = useState<boolean>(false);
  const [customerLiveCoords, setCustomerLiveCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationShareError, setLocationShareError] = useState<string | null>(null);
  const customerWatchRef = useRef<number | null>(null);

  // Sync pickup coordinates when global location updates
  useEffect(() => {
    if (location.latitude && location.longitude) {
      setPickupLat(location.latitude);
      setPickupLng(location.longitude);
      if (location.formattedAddress) {
        setPickupAddress(location.formattedAddress);
      }
    }
  }, [location]);

  // Network online/offline listeners
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => setIsOnlineNetwork(true);
    const onOffline = () => setIsOnlineNetwork(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Fetch active ride (and terminal completed/cancelled transitions for the ride being tracked)
  const fetchActiveRide = useCallback(async () => {
    try {
      const token = await getBearerToken();
      if (!token) return;
      const res = await fetch('/api/rides/active', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.ride) {
          persistTrackedRideId(data.ride.id);
          setActiveRide(data.ride);
          if (data.ride.customerShareLocation && !isSharingLiveLocation && data.ride.customerLiveLat != null && data.ride.customerLiveLng != null) {
            setCustomerLiveCoords({ lat: data.ride.customerLiveLat, lng: data.ride.customerLiveLng });
          }
          return;
        }

        // If no active ride, check if our previously tracked ride just completed or cancelled
        const prevTrackedId = trackedRideIdRef.current || activeRideRef.current?.id;
        if (prevTrackedId) {
          const statusRes = await fetch(`/api/rides/status/${encodeURIComponent(prevTrackedId)}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (statusRes.ok) {
            const statusData = await statusRes.json();
            if (statusData.success && statusData.ride) {
              if (statusData.ride.status === 'completed' || statusData.ride.status === 'cancelled') {
                setActiveRide(statusData.ride);
                setLiveRouteInfo(null);
                setIsDriverCardOpen(false);
                persistTrackedRideId(null);
                return;
              }
            }
          }
          persistTrackedRideId(null);
        }

        // Preserve terminal banner until user explicitly dismisses it
        if (activeRideRef.current && (activeRideRef.current.status === 'completed' || activeRideRef.current.status === 'cancelled')) {
          return;
        }
        setActiveRide(null);
      }
    } catch (_e) {}
  }, [getBearerToken, isSharingLiveLocation, persistTrackedRideId]);

  const isRideOngoing = Boolean(
    activeRide && ['requested', 'accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(activeRide.status)
  );

  // Adaptive polling + visibility/network foreground recovery
  useEffect(() => {
    if (!currentUser) return;
    fetchActiveRide();

    const pollMs = isRideOngoing ? 2500 : 12000;
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchActiveRide();
      }
    }, pollMs);

    const onVisibilityOrOnline = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchActiveRide();
      }
    };
    window.addEventListener('visibilitychange', onVisibilityOrOnline);
    window.addEventListener('online', onVisibilityOrOnline);

    return () => {
      clearInterval(interval);
      window.removeEventListener('visibilitychange', onVisibilityOrOnline);
      window.removeEventListener('online', onVisibilityOrOnline);
    };
  }, [currentUser, isRideOngoing, fetchActiveRide]);

  // Optional Supabase Realtime subscription as a fast-path wake-up on active ride updates
  useEffect(() => {
    if (!currentUser || !activeRide?.id || !isRideOngoing) return;
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`ride-track-${activeRide.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'ride_bookings', filter: `id=eq.${activeRide.id}` },
        () => {
          fetchActiveRide();
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [currentUser, activeRide?.id, isRideOngoing, fetchActiveRide]);

  // Handle toggling customer live location sharing
  const handleToggleCustomerLocation = useCallback(async () => {
    if (!activeRide) return;
    const token = await getBearerToken();
    if (!token) return;

    if (isSharingLiveLocation) {
      // Turn off
      if (customerWatchRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(customerWatchRef.current);
        customerWatchRef.current = null;
      }
      setIsSharingLiveLocation(false);
      setCustomerLiveCoords(null);

      fetch('/api/rides/customer/location', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          rideId: activeRide.id,
          shareLocation: false
        })
      }).catch(() => {});
    } else {
      // Turn on
      setLocationShareError(null);
      if (!('geolocation' in navigator)) {
        setLocationShareError('Geolocation is not supported by your browser.');
        return;
      }

      setIsSharingLiveLocation(true);
      customerWatchRef.current = navigator.geolocation.watchPosition(
        async (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setCustomerLiveCoords(coords);
          const freshToken = await getBearerToken();
          if (!freshToken) return;

          fetch('/api/rides/customer/location', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${freshToken}`
            },
            body: JSON.stringify({
              rideId: activeRide.id,
              lat: coords.lat,
              lng: coords.lng,
              shareLocation: true
            })
          }).catch(() => {});
        },
        (err) => {
          console.warn('Customer geolocation error:', err.message);
          setLocationShareError('GPS permission denied or signal unavailable.');
          setIsSharingLiveLocation(false);
        },
        { enableHighAccuracy: true, maximumAge: 6000, timeout: 12000 }
      );
    }
  }, [activeRide, getBearerToken, isSharingLiveLocation]);

  // Clean up customer GPS watcher immediately when ride finishes, cancels, or closes
  useEffect(() => {
    const isTerminal = !activeRide || activeRide.status === 'completed' || activeRide.status === 'cancelled';
    if (isTerminal && customerWatchRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(customerWatchRef.current);
      customerWatchRef.current = null;
      setIsSharingLiveLocation(false);
      setCustomerLiveCoords(null);
    }
  }, [activeRide]);

  // Honest GPS freshness & permission state helper
  const getDriverTrackingInfo = (ride: RideBooking) => {
    if (!ride.driverId || ride.status === 'requested') {
      return {
        label: 'Finding a driver',
        detail: 'Waiting for a nearby verified driver to accept your request.',
        status: 'finding' as const,
        dot: 'bg-[#F95C4B]',
        isStale: false,
        canShowMarker: false
      };
    }

    if (ride.status === 'completed') {
      return {
        label: 'Trip completed',
        detail: 'Live location sharing stopped automatically when your trip ended.',
        status: 'stopped' as const,
        dot: 'bg-emerald-600',
        isStale: false,
        canShowMarker: false
      };
    }

    if (ride.status === 'cancelled') {
      return {
        label: 'Ride cancelled',
        detail: 'Live location sharing stopped immediately upon cancellation.',
        status: 'stopped' as const,
        dot: 'bg-red-600',
        isStale: false,
        canShowMarker: false
      };
    }

    if (ride.driverLocationStatus === 'permission_denied') {
      return {
        label: 'Location permission denied',
        detail: ride.driverLocationError || 'Driver has not enabled location permission yet. Pin is hidden.',
        status: 'permission_denied' as const,
        dot: 'bg-red-600',
        isStale: true,
        canShowMarker: false
      };
    }

    const hasCoords = Number.isFinite(ride.driverLat) && Number.isFinite(ride.driverLng);
    if (!hasCoords || ride.driverLocationStatus === 'unavailable') {
      return {
        label: 'Location unavailable',
        detail: ride.driverLocationError || 'Driver assigned. Waiting for driver’s verified GPS fix.',
        status: 'unavailable' as const,
        dot: 'bg-amber-500',
        isStale: true,
        canShowMarker: false
      };
    }

    if (!ride.driverLocationUpdatedAt) {
      return {
        label: 'Location unavailable',
        detail: 'No recent GPS timestamp received from driver.',
        status: 'unavailable' as const,
        dot: 'bg-amber-500',
        isStale: true,
        canShowMarker: hasCoords
      };
    }

    const secondsAgo =
      ride.driverLocationFreshnessSeconds != null
        ? ride.driverLocationFreshnessSeconds
        : Math.max(0, Math.round((Date.now() - new Date(ride.driverLocationUpdatedAt).getTime()) / 1000));

    if (secondsAgo <= 30) {
      return {
        label: `Live GPS · ${secondsAgo}s ago`,
        detail: 'Driver GPS is actively updating.',
        status: 'live' as const,
        dot: 'bg-emerald-500',
        isStale: false,
        canShowMarker: true
      };
    }

    const ageText = secondsAgo < 60 ? `${secondsAgo}s` : `${Math.round(secondsAgo / 60)}m`;
    return {
      label: `Location stale · ${ageText} ago`,
      detail: `Last verified driver GPS update was ${ageText} ago. Waiting for a fresh ping.`,
      status: 'stale' as const,
      dot: 'bg-amber-500',
      isStale: true,
      canShowMarker: secondsAgo <= 180
    };
  };

  // Request fare estimates whenever pickup and dropoff are both set
  const requestEstimate = useCallback(async (pLat: number, pLng: number, dLat: number, dLng: number) => {
    setIsEstimating(true);
    setEstimateError(null);
    try {
      const res = await fetch('/api/rides/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupLat: pLat,
          pickupLng: pLng,
          dropoffLat: dLat,
          dropoffLng: dLng,
          currency: globalCurrency.displayCurrency || 'LKR'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        // Canonicalize and deduplicate estimates so alias keys like 'tuk_tuk' or 'motorbike' never render duplicates
        const rawEstimates: RideFareEstimate[] = data.estimates || [];
        const seenCategories = new Set<string>();
        const cleanEstimates: RideFareEstimate[] = [];
        for (const est of rawEstimates) {
          const canonical = est.category === 'tuk_tuk' ? 'tuktuk' : (est.category === 'motorbike' ? 'bike' : est.category);
          if (!seenCategories.has(canonical)) {
            seenCategories.add(canonical);
            cleanEstimates.push({ ...est, category: canonical as VehicleCategory });
          }
        }
        setEstimates(cleanEstimates);
        setEstimateDistanceKm(data.estimatedDistanceKm || 0);
        setEstimateDurationMins(data.estimatedDurationMins || 0);
      } else {
        setEstimateError(data.error || 'Failed to estimate ride fares.');
      }
    } catch (err: any) {
      setEstimateError(err.message || 'Error connecting to ride routing service.');
    } finally {
      setIsEstimating(false);
    }
  }, [globalCurrency.displayCurrency]);

  // Trigger estimate when both pickup and dropoff coordinates are confirmed
  useEffect(() => {
    if (
      pickupLat != null &&
      pickupLng != null &&
      dropoffLat != null &&
      dropoffLng != null &&
      Number.isFinite(pickupLat) &&
      Number.isFinite(pickupLng)
    ) {
      requestEstimate(pickupLat, pickupLng, dropoffLat, dropoffLng);
    }
  }, [pickupLat, pickupLng, dropoffLat, dropoffLng, requestEstimate]);

  // Handle confirming location from GoogleMapPinPicker
  const handlePinConfirm = (result: PinLocationResult) => {
    const lat = result.latitude ?? result.lat;
    const lng = result.longitude ?? result.lng;
    const addr = result.formattedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

    if (activePickerTarget === 'pickup') {
      setPickupLat(lat);
      setPickupLng(lng);
      setPickupAddress(addr);
    } else if (activePickerTarget === 'dropoff') {
      setDropoffLat(lat);
      setDropoffLng(lng);
      setDropoffAddress(addr);
    }
    setActivePickerTarget(null);
  };

  // Submit Ride Request
  const handleRequestRide = async () => {
    if (!currentUser) {
      setActiveView('sign_in');
      return;
    }
    if (pickupLat == null || pickupLng == null || !pickupAddress.trim()) {
      setEstimateError('Please select a pickup location on the map.');
      return;
    }
    if (!dropoffLat || !dropoffLng || !dropoffAddress.trim()) {
      setEstimateError('Please enter a destination to request a ride.');
      return;
    }

    setIsRequesting(true);
    setRequestError(null);
    try {
      const token = await getBearerToken();
      if (!token) {
        setActiveView('sign_in');
        return;
      }
      const res = await fetch('/api/rides/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          pickupLat,
          pickupLng,
          pickupAddress,
          dropoffLat,
          dropoffLng,
          dropoffAddress,
          vehicleCategory: selectedCategory,
          paymentMethod: 'cash'
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        persistTrackedRideId(data.ride.id);
        setLiveRouteInfo(null);
        setIsDriverCardOpen(false);
        setActiveRide(data.ride);
      } else {
        setRequestError(data.error || 'Failed to submit ride request.');
      }
    } catch (err: any) {
      setRequestError(err.message || 'Network error submitting ride request.');
    } finally {
      setIsRequesting(false);
    }
  };

  // Cancel Active Ride
  const handleCancelRide = async () => {
    if (!activeRide) return;
    setIsCancelling(true);
    setCancelError(null);
    try {
      const token = await getBearerToken();
      if (!token) {
        setCancelError('Please sign in again to cancel this ride.');
        return;
      }
      const res = await fetch('/api/rides/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          rideId: activeRide.id,
          reason: cancelReason
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        persistTrackedRideId(null);
        setLiveRouteInfo(null);
        setIsDriverCardOpen(false);
        setActiveRide(data.ride || null);
        setIsCancelModalOpen(false);
      } else {
        setCancelError(data.error || 'Could not cancel ride.');
      }
    } catch (err: any) {
      setCancelError(err?.message || 'Error cancelling ride.');
    } finally {
      setIsCancelling(false);
    }
  };

  // Load Ride History
  const fetchHistory = async () => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const token = await getBearerToken();
      if (!token) {
        setRideHistory([]);
        setHistoryError('Sign in to view your ride history.');
        return;
      }
      const res = await fetch('/api/rides/history', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Failed to load ride history (${res.status}).`);
      }
      setRideHistory(Array.isArray(data.rides) ? data.rides : []);
    } catch (err: any) {
      setHistoryError(err?.message || 'Failed to load ride history.');
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'history') {
      fetchHistory();
    }
  }, [activeTab]);

  const selectedEstimate = estimates.find(e => e.category === selectedCategory);

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] md:pb-12 space-y-5 text-[#31372B]">
      {/* Header Breadcrumbs / Navigation */}
      <div className="findora-glass rounded-2xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (onBack) onBack();
              else setActiveView('home');
            }}
            className="p-2.5 glass-btn-secondary text-[#31372B] rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Back to Marketplace"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight text-[#31372B]">
            Book a Ride
          </h1>
        </div>

        {/* Tab Toggle: Book Ride vs Ride History */}
        <div className="glass-surface flex items-center p-1 rounded-2xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('book')}
            className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'book'
                ? 'bg-[#31372B] text-[#FAF7EE] shadow-[0_8px_18px_-6px_rgba(49,55,43,0.38)]'
                : 'text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            Book Ride
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'history'
                ? 'bg-[#31372B] text-[#FAF7EE] shadow-[0_8px_18px_-6px_rgba(49,55,43,0.38)]'
                : 'text-[#5C6355] hover:text-[#31372B]'
            }`}
          >
            Past Rides
          </button>
        </div>
      </div>

      {activeTab === 'history' ? (
        /* Ride History List */
        <div className="findora-glass rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between pb-1">
            <h2 className="font-editorial text-lg font-semibold text-[#31372B]">Your Ride Activity</h2>
            <button
              type="button"
              onClick={fetchHistory}
              disabled={isLoadingHistory}
              className="p-2 glass-btn-secondary rounded-xl text-[#5C6355] hover:text-[#31372B] transition-colors cursor-pointer"
              title="Refresh History"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingHistory ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {isLoadingHistory ? (
            <div className="py-12 text-center text-[#5C6355] text-xs">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#C93B2B]" />
              Loading ride history...
            </div>
          ) : historyError ? (
            <div className="py-10 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
              <p className="text-xs font-semibold text-red-700">{historyError}</p>
              <button
                type="button"
                onClick={fetchHistory}
                className="px-4 py-2 findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Retry
              </button>
            </div>
          ) : rideHistory.length === 0 ? (
            <div className="py-12 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-[#E8DEC8]/50 text-[#31372B] flex items-center justify-center mx-auto">
                <RideVehicleIcon category="tuktuk" className="w-7 h-7" />
              </div>
              <p className="font-editorial text-base font-semibold text-[#31372B]">No rides yet</p>
              <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
                When you complete or cancel rides, your past trips and driver receipts will appear here.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('book')}
                className="mt-2 px-5 py-2.5 findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Book Your First Ride
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {rideHistory.map(ride => {
                const histVehicleCat = ride.vehicleDetails?.category || ride.vehicleCategory;
                const histVehicleMeta = getVehicleCategoryMeta(histVehicleCat);
                return (
                <div key={ride.id} className="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#E8DEC8]/45 text-[#31372B] flex items-center justify-center shrink-0 mt-0.5">
                      <RideVehicleIcon category={histVehicleCat} className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="font-bold text-[#31372B]">
                          {histVehicleMeta.shortLabel}
                        </span>
                        <span aria-hidden="true" className="text-[#5C6355]">·</span>
                        <span className={`font-semibold ${
                          ride.status === 'completed'
                            ? 'text-emerald-700'
                            : ride.status === 'cancelled'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}>
                          {ride.status === 'completed' ? 'Trip completed' : ride.status === 'cancelled' ? 'Ride cancelled' : ride.status}
                        </span>
                        <span aria-hidden="true" className="text-[#5C6355]">·</span>
                        <span className="text-[11px] text-[#5C6355] tabular-nums">
                          {new Date(ride.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="text-xs text-[#5C6355] space-y-0.5">
                        <p className="truncate max-w-md">
                          <strong className="text-[#31372B]">From:</strong> {ride.pickupAddress}
                        </p>
                        <p className="truncate max-w-md">
                          <strong className="text-[#31372B]">To:</strong> {ride.dropoffAddress}
                        </p>
                      </div>

                      {ride.driverName && (
                        <p className="text-[11px] text-[#C93B2B] font-medium">
                          Driver: {ride.driverName} {ride.driverCode ? `(${ride.driverCode})` : ''} {ride.vehicleDetails?.plate ? `· ${ride.vehicleDetails.plate}` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-right sm:shrink-0">
                    <div className="text-sm font-bold font-mono tabular-nums text-[#31372B]">
                      {formatPrice(ride.actualFare || ride.estimatedFare, ride.currency || 'LKR')}
                    </div>
                    <div className="text-[11px] text-[#5C6355] font-mono tabular-nums">
                      {ride.estimatedDistanceKm} km · {ride.paymentMethod.toUpperCase()}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeRide ? (
        /* Active or Recently Completed/Cancelled Ride Status Card / Live Tracker */
        (() => {
          const trackingInfo = getDriverTrackingInfo(activeRide);
          const assignedVehicleCat = canonicalizeVehicleCategory(
            activeRide.vehicleDetails?.category || activeRide.vehicleCategory
          ) || activeRide.vehicleCategory;
          const assignedVehicleMeta = getVehicleCategoryMeta(assignedVehicleCat);
          const isTerminal = activeRide.status === 'completed' || activeRide.status === 'cancelled';
          const canShowDriverMarker =
            !isTerminal &&
            trackingInfo.canShowMarker &&
            Number.isFinite(activeRide.driverLat) &&
            Number.isFinite(activeRide.driverLng);
          const displayedEtaMins =
            !isTerminal && canShowDriverMarker && !trackingInfo.isStale
              ? (liveRouteInfo?.provider && liveRouteInfo.provider !== 'fallback'
                  ? liveRouteInfo.durationMins
                  : activeRide.calculatedEtaMins)
              : undefined;

          const statusHeadline =
            activeRide.status === 'requested'
              ? 'Finding a driver'
              : activeRide.status === 'accepted'
              ? 'Driver assigned'
              : activeRide.status === 'driver_arriving'
              ? 'Driver assigned · En route to pickup'
              : activeRide.status === 'arrived'
              ? 'Driver assigned · Arrived at pickup'
              : activeRide.status === 'in_progress'
              ? 'Trip started'
              : activeRide.status === 'completed'
              ? 'Trip completed'
              : 'Ride cancelled';

          const routeOrigin =
            canShowDriverMarker && (activeRide.status === 'in_progress' || ['accepted', 'driver_arriving', 'arrived'].includes(activeRide.status))
              ? { lat: activeRide.driverLat!, lng: activeRide.driverLng! }
              : { lat: activeRide.pickupLat, lng: activeRide.pickupLng };

          const routeDest =
            activeRide.status === 'in_progress' || !canShowDriverMarker
              ? { lat: activeRide.dropoffLat, lng: activeRide.dropoffLng }
              : { lat: activeRide.pickupLat, lng: activeRide.pickupLng };

          const routeFitKey = `${activeRide.id}:${activeRide.status === 'in_progress' ? 'trip' : 'pickup'}:${canShowDriverMarker ? 'drv' : 'nodrv'}`;

          const extraBoundsPoints = [
            { lat: activeRide.pickupLat, lng: activeRide.pickupLng },
            { lat: activeRide.dropoffLat, lng: activeRide.dropoffLng },
            ...(canShowDriverMarker ? [{ lat: activeRide.driverLat!, lng: activeRide.driverLng! }] : [])
          ];

          return (
        <div className="findora-glass rounded-3xl p-4 sm:p-6 space-y-5">
          {!isOnlineNetwork && (
            <div role="status" className="p-3.5 bg-amber-50/75 backdrop-blur-xl rounded-2xl text-xs text-amber-900 flex items-center gap-2 shadow-[0_8px_22px_-8px_rgba(180,83,9,0.14),inset_0_1px_0_rgba(255,255,255,0.7)]">
              <WifiOff className="w-4 h-4 shrink-0 text-amber-700" />
              <span>Network connection lost. Live updates will resume automatically when back online.</span>
            </div>
          )}

          {/* Status banner with honest GPS state & real ETA */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                activeRide.status === 'completed'
                  ? 'bg-emerald-500/12 text-emerald-800'
                  : activeRide.status === 'cancelled'
                  ? 'bg-red-500/12 text-red-700'
                  : 'bg-[#F95C4B]/12 text-[#C93B2B]'
              }`}>
                <RideVehicleIcon category={assignedVehicleCat} className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${trackingInfo.dot}`} />
                  <span className={`font-semibold ${
                    activeRide.status === 'cancelled'
                      ? 'text-red-700'
                      : activeRide.status === 'completed'
                      ? 'text-emerald-700'
                      : 'text-[#C93B2B]'
                  }`}>
                    {statusHeadline}
                  </span>

                  {/* Honest Driver GPS State Indicator */}
                  {activeRide.driverId && !isTerminal && (
                    <>
                      <span aria-hidden="true" className="text-[#5C6355]">·</span>
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums font-semibold ${
                        trackingInfo.status === 'permission_denied'
                          ? 'text-red-700'
                          : trackingInfo.status === 'unavailable' || trackingInfo.status === 'stale'
                          ? 'text-amber-800'
                          : 'text-[#31372B]'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${trackingInfo.dot}`} />
                        <span>{trackingInfo.label}</span>
                      </span>
                    </>
                  )}

                  {/* Real-Time Road ETA (only shown when driver GPS is fresh & verified) */}
                  {displayedEtaMins != null && (
                    <>
                      <span aria-hidden="true" className="text-[#5C6355]">·</span>
                      <span className="text-[11px] font-mono tabular-nums font-bold text-emerald-800">
                        ETA ~{displayedEtaMins} min{displayedEtaMins === 1 ? '' : 's'}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="font-editorial text-lg sm:text-xl font-semibold text-[#31372B] truncate mt-0.5">
                  {activeRide.status === 'requested'
                    ? 'Matching with nearby verified driver'
                    : activeRide.status === 'completed'
                    ? `Trip completed with ${activeRide.driverName || 'Findora Driver'}`
                    : activeRide.status === 'cancelled'
                    ? `Ride cancelled (${activeRide.cancelledBy === 'driver' ? 'by driver' : 'by you'})`
                    : `${activeRide.status === 'in_progress' ? 'On trip' : 'Assigned'}: ${activeRide.driverName || 'Findora Driver'}`}
                </h2>
                <p className="text-xs text-[#5C6355] mt-0.5">{trackingInfo.detail}</p>
              </div>
            </div>

            {/* Action Buttons: Cancel active ride OR dismiss completed/cancelled card */}
            {!isTerminal ? (
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(true)}
                className="min-h-[40px] px-4 py-2 bg-red-50/75 backdrop-blur-xl text-red-700 hover:bg-red-100/85 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-[0_6px_16px_-8px_rgba(185,28,28,0.16),inset_0_1px_0_rgba(255,255,255,0.75)]"
              >
                Cancel Ride
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    persistTrackedRideId(null);
                    setActiveRide(null);
                    setLiveRouteInfo(null);
                    setActiveTab('history');
                  }}
                  className="min-h-[40px] px-4 py-2 glass-btn-secondary text-[#31372B] text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  Past Rides
                </button>
                <button
                  type="button"
                  onClick={() => {
                    persistTrackedRideId(null);
                    setActiveRide(null);
                    setLiveRouteInfo(null);
                    setIsDriverCardOpen(false);
                  }}
                  className="min-h-[40px] px-4 py-2 findora-btn-coral text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                >
                  Book Another Ride
                </button>
              </div>
            )}
          </div>

          {/* Terminal Cancellation Reason Notice */}
          {activeRide.status === 'cancelled' && activeRide.cancellationReason && (
            <div className="p-3.5 bg-red-50/75 backdrop-blur-xl rounded-2xl text-xs text-red-900 flex items-start gap-2.5 shadow-[0_8px_20px_-8px_rgba(185,28,28,0.14),inset_0_1px_0_rgba(255,255,255,0.7)]">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Cancellation Reason: {activeRide.cancellationReason}</p>
                <p className="text-[11px] text-red-800 mt-0.5">
                  No active GPS tracking is taking place for this cancelled ride.
                </p>
              </div>
            </div>
          )}

          {/* Assigned Driver Details & Vehicle Info */}
          {activeRide.driverId && (
            <div className="glass-surface rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-[#31372B] text-[#FAF7EE] flex items-center justify-center shrink-0">
                  <RideVehicleIcon category={assignedVehicleCat} className="w-7 h-7" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <h3 className="text-sm font-bold text-[#31372B]">{activeRide.driverName || 'Assigned Driver'}</h3>
                    {activeRide.driverCode && (
                      <>
                        <span aria-hidden="true" className="text-[#5C6355]">·</span>
                        <span className="text-[11px] font-mono tabular-nums font-bold text-[#31372B]">
                          {activeRide.driverCode}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[#5C6355]">·</span>
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Verified Driver
                    </span>
                  </div>
                  <p className="text-xs text-[#5C6355] mt-0.5 flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-[#31372B]">{assignedVehicleMeta.shortLabel}</span>
                    <span>
                      {[activeRide.vehicleDetails?.color, activeRide.vehicleDetails?.make, activeRide.vehicleDetails?.model]
                        .filter(Boolean)
                        .join(' ')}
                    </span>
                    {(activeRide.vehicleDetails?.plate || activeRide.vehicleDetails?.licensePlate) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-bold text-[#31372B] tabular-nums">
                          {activeRide.vehicleDetails?.plate || activeRide.vehicleDetails?.licensePlate}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              {activeRide.driverPhone && !isTerminal && (
                <a
                  href={`tel:${activeRide.driverPhone}`}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 findora-btn-coral text-xs font-semibold rounded-xl transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call Driver ({activeRide.driverPhone})</span>
                </a>
              )}
            </div>
          )}

          {/* Customer Live Location Sharing Toggle Bar (Privacy-gated to assigned active trip) */}
          {!isTerminal && activeRide.driverId && (
            <div className="glass-surface rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isSharingLiveLocation ? 'bg-[#F95C4B] text-[#FAF7EE]' : 'bg-[#E8DEC8]/50 text-[#5C6355]'
                }`}>
                  <Navigation className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-[#31372B] flex items-center gap-2 flex-wrap">
                    <span>Share My Pickup Location</span>
                    {isSharingLiveLocation && (
                      <span className="text-[11px] font-bold text-[#C93B2B]">
                        · Active for this ride
                      </span>
                    )}
                  </div>
                  <p className="text-[#5C6355] text-[11px]">
                    {isSharingLiveLocation
                      ? 'Your driver sees your live GPS pin until the trip ends or you stop sharing.'
                      : 'Optional: share your GPS pin only with your assigned driver at pickup.'}
                  </p>
                  {locationShareError && (
                    <p className="text-red-700 text-[11px] mt-0.5">{locationShareError}</p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleCustomerLocation}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  isSharingLiveLocation
                    ? 'glass-btn-secondary text-[#C93B2B]'
                    : 'findora-btn-obsidian'
                }`}
              >
                {isSharingLiveLocation ? 'Stop Sharing Location' : 'Share My Live GPS'}
              </button>
            </div>
          )}

          {/* Route Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-xl bg-emerald-500/12 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[#5C6355]">Pickup Point</div>
                  <div className="text-xs font-bold text-[#31372B]">{activeRide.pickupAddress}</div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-xl bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center shrink-0 mt-0.5">
                  <Navigation className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-[#5C6355]">Destination</div>
                  <div className="text-xs font-bold text-[#31372B]">{activeRide.dropoffAddress}</div>
                </div>
              </div>
            </div>

            <div className="glass-surface rounded-2xl p-4 flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5C6355]">Vehicle Class</span>
                <span className="font-bold text-[#31372B] flex items-center gap-1.5">
                  <RideVehicleIcon category={assignedVehicleCat} className="w-4 h-4 text-[#C93B2B]" />
                  <span>{assignedVehicleMeta.shortLabel}</span>
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5C6355]">
                  {canShowDriverMarker && liveRouteInfo ? 'Live Route Remaining' : 'Trip Distance'}
                </span>
                <span className="font-bold font-mono tabular-nums text-[#31372B]">
                  {canShowDriverMarker && liveRouteInfo ? liveRouteInfo.distanceKm : activeRide.estimatedDistanceKm} km
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#5C6355]">{activeRide.status === 'completed' ? 'Final Fare' : 'Estimated Fare'}</span>
                <span className="text-base font-bold font-mono tabular-nums text-[#C93B2B]">
                  {formatPrice(activeRide.actualFare || activeRide.estimatedFare, activeRide.currency || 'LKR')}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs pt-2">
                <span className="text-[#5C6355]">Payment Method</span>
                <span className="font-semibold text-[#31372B]">Cash on Dropoff</span>
              </div>
            </div>
          </div>

          {/* Real-time Visual Tracking Map (active states only; terminal rides show route endpoint summary without live GPS) */}
          {!isTerminal && (
          <div className="h-80 sm:h-[420px] w-full rounded-3xl overflow-hidden relative bg-[#E8DEC8]/35 shadow-[0_14px_34px_-12px_rgba(49,55,43,0.14)]">
            {mapsApiKey ? (
              <APIProvider apiKey={mapsApiKey} libraries={['places', 'routes', 'marker']}>
                <Map
                  style={{ width: '100%', height: '100%' }}
                  defaultCenter={{ lat: activeRide.pickupLat, lng: activeRide.pickupLng }}
                  defaultZoom={13}
                  mapId={mapsMapId}
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  disableDefaultUI={false}
                >
                  {/* Distinct Pickup Marker */}
                  <AdvancedMarker position={{ lat: activeRide.pickupLat, lng: activeRide.pickupLng }} title="Pickup Point">
                    <Pin background="#059669" borderColor="#047857" glyphColor="#ffffff" glyph="P" />
                  </AdvancedMarker>

                  {/* Distinct Destination Marker */}
                  <AdvancedMarker position={{ lat: activeRide.dropoffLat, lng: activeRide.dropoffLng }} title="Destination">
                    <Pin background="#DC2626" borderColor="#B91C1C" glyphColor="#ffffff" glyph="D" />
                  </AdvancedMarker>

                  {/* Smoothly Animated Assigned Driver GPS Marker with Compact Tag & Vehicle Icon */}
                  {canShowDriverMarker && (
                    <AnimatedDriverMarker
                      position={{ lat: activeRide.driverLat!, lng: activeRide.driverLng! }}
                      bearing={activeRide.driverBearing}
                      driverName={activeRide.driverName}
                      driverCode={activeRide.driverCode}
                      vehicleCategory={assignedVehicleCat}
                      vehiclePlate={activeRide.vehicleDetails?.plate || activeRide.vehicleDetails?.licensePlate}
                      locationStatus={activeRide.driverLocationStatus}
                      isStale={trackingInfo.isStale}
                      isSelected={isDriverCardOpen}
                      onSelect={() => setIsDriverCardOpen(prev => !prev)}
                    />
                  )}

                  {/* Customer Live GPS Marker if shared */}
                  {isSharingLiveLocation && customerLiveCoords && (
                    <AdvancedMarker position={customerLiveCoords} title="Your Live Location">
                      <div className="p-1.5 bg-blue-600 text-white rounded-full shadow-[0_4px_12px_rgba(37,99,235,0.45)]">
                        <User className="w-3.5 h-3.5" />
                      </div>
                    </AdvancedMarker>
                  )}

                  {/* Real-time Road Route Polyline (preserves user pan/zoom; throttled on GPS moves) */}
                  <GoogleMapsRoutePolyline
                    origin={routeOrigin}
                    destination={routeDest}
                    vehicleCategory={assignedVehicleCat}
                    strokeColor="#F95C4B"
                    fitKey={routeFitKey}
                    recenterSignal={recenterSignal}
                    extraBoundsPoints={extraBoundsPoints}
                    onRouteCalculated={(info) => {
                      if (canShowDriverMarker) {
                        setLiveRouteInfo(info);
                      }
                    }}
                  />
                </Map>

                {/* Top-Left Honest Status Overlay (Location Permission Denied / Unavailable / Stale) */}
                {activeRide.driverId && trackingInfo.status !== 'live' && (
                  <div
                    role="status"
                    className={`absolute top-3 left-3 right-14 sm:right-auto sm:max-w-sm z-10 px-3.5 py-2 rounded-2xl backdrop-blur-xl text-xs font-semibold shadow-[0_10px_24px_-8px_rgba(20,24,18,0.35)] flex items-center gap-2 ${
                      trackingInfo.status === 'permission_denied'
                        ? 'bg-red-600/88 text-white'
                        : 'bg-amber-500/90 text-white'
                    }`}
                  >
                    <LocateOff className="w-4 h-4 shrink-0" />
                    <span className="truncate">{trackingInfo.label} — {trackingInfo.detail}</span>
                  </div>
                )}

                {/* Top-Right Recenter / Fit Route Control (keeps manual pan/zoom effortless) */}
                <button
                  type="button"
                  onClick={() => setRecenterSignal(s => s + 1)}
                  aria-label="Fit pickup, driver, and destination on map"
                  title="Recenter Route"
                  className="absolute top-3 right-3 z-10 min-w-[44px] min-h-[44px] px-3.5 py-2 bg-[#FAF7EE]/72 hover:bg-[#FAF7EE]/95 backdrop-blur-2xl text-[#31372B] rounded-full shadow-[0_10px_24px_-8px_rgba(49,55,43,0.22),inset_0_1px_0_rgba(255,255,255,0.75)] flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Crosshair className="w-4 h-4 text-[#C93B2B]" />
                  <span className="hidden sm:inline">Fit Route</span>
                </button>

                {/* Accessible Non-Clipping Interactive Driver & Vehicle Summary Card (on Marker Click) */}
                {isDriverCardOpen && activeRide.driverId && (
                  <div
                    role="dialog"
                    aria-label="Assigned driver and vehicle details"
                    className="absolute left-3 right-3 bottom-3 sm:left-auto sm:right-3 sm:w-80 z-20 findora-glass-elevated rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#31372B] text-[#FAF7EE] flex items-center justify-center shrink-0">
                          <RideVehicleIcon category={assignedVehicleCat} className="w-6 h-6" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#31372B] truncate">
                            {activeRide.driverName || 'Assigned Driver'}
                          </div>
                          <div className="text-[11px] font-mono text-[#C93B2B] font-semibold">
                            {activeRide.driverCode || ''} · {assignedVehicleMeta.shortLabel}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsDriverCardOpen(false)}
                        aria-label="Close driver details"
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="text-xs text-[#31372B] glass-surface rounded-xl p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#5C6355]">Vehicle</span>
                        <span className="font-semibold truncate">
                          {[activeRide.vehicleDetails?.color, activeRide.vehicleDetails?.make, activeRide.vehicleDetails?.model]
                            .filter(Boolean)
                            .join(' ') || assignedVehicleMeta.label}
                        </span>
                      </div>
                      {(activeRide.vehicleDetails?.plate || activeRide.vehicleDetails?.licensePlate) && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#5C6355]">Plate</span>
                          <span className="font-mono tabular-nums font-bold">
                            {activeRide.vehicleDetails?.plate || activeRide.vehicleDetails?.licensePlate}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#5C6355]">GPS Status</span>
                        <span className="font-mono tabular-nums text-[11px] font-semibold">{trackingInfo.label}</span>
                      </div>
                      {displayedEtaMins != null && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#5C6355]">Estimated Arrival</span>
                          <span className="font-mono tabular-nums font-bold text-emerald-700">~{displayedEtaMins} mins</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </APIProvider>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#FAF7EE]/85 text-[#31372B] space-y-2">
                <RideVehicleIcon category={assignedVehicleCat} className="w-10 h-10 text-[#C93B2B]" />
                <h4 className="font-editorial text-base font-semibold text-[#31372B]">{statusHeadline}</h4>
                <p className="text-xs text-[#5C6355] max-w-sm">
                  {canShowDriverMarker
                    ? `Driver verified GPS: (${activeRide.driverLat!.toFixed(4)}, ${activeRide.driverLng!.toFixed(4)})`
                    : trackingInfo.detail}
                </p>
              </div>
            )}
          </div>
          )}
        </div>
          );
        })()
      ) : (
        /* Ride Booking Form & Vehicle Category Selector */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Left Column: Route Inputs & Vehicle Categories */}
          <div className="lg:col-span-5 space-y-4">
            {/* Location Inputs Card */}
            <div className="findora-glass rounded-2xl p-4 sm:p-5 space-y-3.5">
              <h2 className="font-editorial text-base font-semibold text-[#31372B]">
                Plan Your Journey
              </h2>

              {/* Pickup Input */}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label htmlFor="pickup-location-input" className="text-xs font-semibold text-[#31372B] truncate">
                    Pickup Location
                  </label>
                  <button
                    type="button"
                    onClick={() => setActivePickerTarget('pickup')}
                    className="text-[11px] text-[#C93B2B] hover:underline font-semibold cursor-pointer shrink-0"
                  >
                    Select on Map
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <MapPin className="h-4 w-4 text-emerald-600 shrink-0" />
                  </div>
                  <input
                    id="pickup-location-input"
                    type="text"
                    value={pickupAddress}
                    onChange={e => setPickupAddress(e.target.value)}
                    placeholder="Enter pickup address or choose on map..."
                    className="w-full pl-9 pr-8 py-2.5 text-xs glass-input rounded-xl text-[#31372B] truncate"
                  />
                  {pickupAddress ? (
                    <button
                      type="button"
                      onClick={() => setPickupAddress('')}
                      className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-[#5C6355] hover:text-[#31372B] cursor-pointer"
                      aria-label="Clear pickup address"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Dropoff Input */}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label htmlFor="dropoff-location-input" className="text-xs font-semibold text-[#31372B] truncate">
                    Destination
                  </label>
                  <button
                    type="button"
                    onClick={() => setActivePickerTarget('dropoff')}
                    className="text-[11px] text-[#C93B2B] hover:underline font-semibold cursor-pointer shrink-0"
                  >
                    Select on Map
                  </button>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Navigation className="h-4 w-4 text-[#C93B2B] shrink-0" />
                  </div>
                  <input
                    id="dropoff-location-input"
                    type="text"
                    value={dropoffAddress}
                    onChange={e => setDropoffAddress(e.target.value)}
                    placeholder="Enter destination address..."
                    className="w-full pl-9 pr-8 py-2.5 text-xs glass-input rounded-xl text-[#31372B] truncate"
                  />
                  {dropoffAddress ? (
                    <button
                      type="button"
                      onClick={() => setDropoffAddress('')}
                      className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-[#5C6355] hover:text-[#31372B] cursor-pointer"
                      aria-label="Clear destination address"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Error Notice */}
              {estimateError && (
                <div className="p-3 bg-red-50/75 backdrop-blur-xl text-red-700 text-xs rounded-2xl flex items-center gap-2 shadow-[0_8px_20px_-8px_rgba(185,28,28,0.14),inset_0_1px_0_rgba(255,255,255,0.7)]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{estimateError}</span>
                </div>
              )}
            </div>

            {/* Vehicle Options List */}
            <div className="findora-glass rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-base font-semibold text-[#31372B]">Choose Vehicle</h3>
                {isEstimating && (
                  <span className="text-[11px] text-[#5C6355] flex items-center gap-1 font-mono">
                    <RefreshCw className="w-3 h-3 animate-spin" /> Calculating...
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                {estimates.length > 0 ? (
                  estimates.map(est => {
                    const isSelected = selectedCategory === est.category;
                    return (
                      <div
                        key={est.category}
                        onClick={() => setSelectedCategory(est.category)}
                        className={`p-3.5 rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-2.5 sm:gap-3.5 backdrop-blur-xl ${
                          isSelected
                            ? 'bg-[#F95C4B]/14 shadow-[0_12px_28px_-10px_rgba(249,92,75,0.28),inset_0_1px_0_rgba(255,255,255,0.75)]'
                            : 'glass-surface hover:bg-[#FAF7EE]/78'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                          <div className={`w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-xl flex items-center justify-center font-bold ${
                            isSelected ? 'bg-[#F95C4B] text-[#FAF7EE]' : 'bg-[#E8DEC8]/60 text-[#31372B]'
                          }`}>
                            <RideVehicleIcon category={est.category} className="w-6 h-6" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <h4 className="text-xs font-bold text-[#31372B] truncate">{est.name}</h4>
                              <span className="text-[11px] text-[#5C6355] flex items-center gap-0.5 shrink-0 font-mono tabular-nums">
                                · <User className="w-2.5 h-2.5" /> {est.capacity}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#5C6355] truncate leading-tight mt-0.5">{est.tagline}</p>
                            {est.availableDriversCount > 0 ? (
                              <span className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1 mt-0.5 truncate">
                                <Radio className="w-2.5 h-2.5 shrink-0" /> {est.availableDriversCount} online driver{est.availableDriversCount > 1 ? 's' : ''} nearby
                              </span>
                            ) : (
                              <span className="text-[10px] text-amber-800 font-medium mt-0.5 block truncate">
                                No drivers currently active nearby
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0 font-mono tabular-nums pl-1.5 sm:pl-2">
                          <div className="text-xs sm:text-sm font-bold text-[#31372B] whitespace-nowrap">
                            {formatPrice(est.estimatedFare, est.currency || 'LKR')}
                          </div>
                          <div className="text-[10px] text-[#5C6355] whitespace-nowrap">
                            ~{est.estimatedDurationMins} mins
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-6 text-center text-xs text-[#5C6355] space-y-1">
                    <p>Enter pickup and destination to view real-time vehicle fares and online driver availability.</p>
                  </div>
                )}
              </div>

              {/* Request Button */}
              <div className="pt-2">
                <button
                  type="button"
                  disabled={isRequesting || !dropoffLat || !dropoffLng}
                  onClick={handleRequestRide}
                  className="w-full min-h-[44px] py-3 px-4 findora-btn-coral disabled:opacity-50 disabled:cursor-not-allowed font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isRequesting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Submitting Ride Request...</span>
                    </>
                  ) : (
                    <>
                      <RideVehicleIcon category={selectedCategory} className="w-4 h-4" />
                      <span>Confirm Request for {selectedEstimate?.name || 'Ride'}</span>
                    </>
                  )}
                </button>
                {requestError && (
                  <p className="text-[11px] text-red-700 font-medium text-center mt-2">
                    {requestError}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Map Preview */}
          <div className="lg:col-span-7 findora-glass rounded-3xl overflow-hidden flex flex-col h-[480px] lg:h-[620px]">
            <div className="p-4 bg-[#FAF7EE]/55 backdrop-blur-xl flex items-center justify-between text-xs">
              <span className="font-semibold text-[#31372B] flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#C93B2B]" />
                Route &amp; Mobility Overview
              </span>
              {estimateDistanceKm > 0 && (
                <span className="font-mono tabular-nums text-[#5C6355]">
                  Distance: <strong className="text-[#31372B]">{estimateDistanceKm} km</strong> · Travel time: <strong className="text-[#31372B]">~{estimateDurationMins} mins</strong>
                </span>
              )}
            </div>

            <div className="relative flex-1 bg-[#E8DEC8]/30">
              {mapsApiKey ? (
                <APIProvider apiKey={mapsApiKey} libraries={['places', 'routes', 'marker']}>
                  <Map
                    style={{ width: '100%', height: '100%' }}
                    defaultCenter={pickupLat != null && pickupLng != null ? { lat: pickupLat, lng: pickupLng } : { lat: 7.8731, lng: 80.7718 }}
                    defaultZoom={pickupLat != null && pickupLng != null ? 12 : 7}
                    mapId={mapsMapId}
                    gestureHandling="greedy"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  >
                    {pickupLat != null && pickupLng != null && (
                      <AdvancedMarker position={{ lat: pickupLat, lng: pickupLng }} title="Pickup">
                        <Pin background="#059669" borderColor="#047857" glyphColor="#ffffff" glyph="P" />
                      </AdvancedMarker>
                    )}
                    {dropoffLat != null && dropoffLng != null && (
                      <AdvancedMarker position={{ lat: dropoffLat, lng: dropoffLng }} title="Destination">
                        <Pin background="#DC2626" borderColor="#B91C1C" glyphColor="#ffffff" glyph="D" />
                      </AdvancedMarker>
                    )}
                    {pickupLat != null && pickupLng != null && dropoffLat != null && dropoffLng != null && (
                      <GoogleMapsRoutePolyline
                        origin={{ lat: pickupLat, lng: pickupLng }}
                        destination={{ lat: dropoffLat, lng: dropoffLng }}
                        vehicleCategory={selectedCategory}
                        strokeColor="#F95C4B"
                        fitKey={`preview:${pickupLat.toFixed(4)},${pickupLng.toFixed(4)}:${dropoffLat.toFixed(4)},${dropoffLng.toFixed(4)}`}
                        onRouteCalculated={({ distanceKm, durationMins }) => {
                          setEstimateDistanceKm(distanceKm);
                          setEstimateDurationMins(durationMins);
                        }}
                      />
                    )}
                  </Map>
                </APIProvider>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3 bg-[#FAF7EE]/80">
                  <div className="w-12 h-12 rounded-xl bg-[#F95C4B]/12 text-[#C93B2B] flex items-center justify-center">
                    <Navigation className="w-6 h-6" />
                  </div>
                  <h4 className="font-editorial text-base font-semibold text-[#31372B]">Interactive Route Ready</h4>
                  <p className="text-xs text-[#5C6355] max-w-sm">
                    Pickup: {pickupAddress}
                    {dropoffAddress && <> <br />Destination: {dropoffAddress}</>}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActivePickerTarget('pickup')}
                      className="px-3.5 py-2 glass-btn-secondary rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Pin Pickup
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePickerTarget('dropoff')}
                      className="px-3.5 py-2 findora-btn-coral rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Pin Destination
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Map Pin Picker Modal */}
      {activePickerTarget && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-[#1E221A]/45 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="map-picker-dialog-title"
        >
          <div className="relative findora-glass-elevated w-full max-w-3xl rounded-3xl flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2.5rem)] overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Top Header Bar */}
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[#FAF7EE]/55 backdrop-blur-xl shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    activePickerTarget === 'pickup' ? 'bg-emerald-500/12 text-emerald-700' : 'bg-[#F95C4B]/12 text-[#C93B2B]'
                  }`}
                >
                  {activePickerTarget === 'pickup' ? (
                    <MapPin className="w-4 h-4" />
                  ) : (
                    <Navigation className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 id="map-picker-dialog-title" className="font-editorial text-base font-semibold text-[#31372B] leading-tight truncate">
                    {activePickerTarget === 'pickup' ? 'Select Passenger Pickup Point' : 'Select Ride Destination'}
                  </h3>
                  <p className="text-[11px] text-[#5C6355] leading-tight truncate">
                    {activePickerTarget === 'pickup'
                      ? 'Confirm your pickup coordinates and street address in Sri Lanka'
                      : 'Choose your destination to calculate accurate upfront fares'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePickerTarget(null)}
                className="p-2 text-[#5C6355] hover:text-[#31372B] hover:bg-[#E8DEC8]/45 rounded-xl transition-colors cursor-pointer shrink-0 ml-2"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body Container with Scroll & Padding */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5">
              <GoogleMapPinPicker
                targetType={activePickerTarget}
                initialLat={activePickerTarget === 'pickup' ? (pickupLat ?? undefined) : (dropoffLat ?? pickupLat ?? undefined)}
                initialLng={activePickerTarget === 'pickup' ? (pickupLng ?? undefined) : (dropoffLng ?? pickupLng ?? undefined)}
                initialAddress={activePickerTarget === 'pickup' ? pickupAddress : (dropoffAddress || '')}
                initialHasSelection={
                  activePickerTarget === 'pickup'
                    ? Boolean(pickupLat != null && pickupLng != null)
                    : Boolean(dropoffLat != null && dropoffLng != null)
                }
                confirmButtonText={
                  activePickerTarget === 'pickup' ? 'Confirm Pickup Point' : 'Confirm Destination'
                }
                onConfirm={handlePinConfirm}
                onCancel={() => setActivePickerTarget(null)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Cancellation Confirmation Modal */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E221A]/45 backdrop-blur-sm">
          <div className="findora-glass-elevated w-full max-w-md rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <AlertCircle className="w-6 h-6" />
              <h3 className="font-editorial text-lg font-semibold text-[#31372B]">Cancel this ride?</h3>
            </div>
            <p className="text-xs text-[#5C6355]">
              Please let us know why you need to cancel this ride request.
            </p>

            <div className="space-y-2">
              {[
                'Change of plans',
                'Driver taking too long',
                'Booked by mistake',
                'Found alternative transport',
                'Other reason'
              ].map(reason => (
                <label
                  key={reason}
                  className="flex items-center gap-2.5 p-3 rounded-2xl glass-surface hover:bg-[#FAF7EE]/78 text-xs font-medium cursor-pointer transition-colors"
                >
                  <input
                    type="radio"
                    name="cancel_reason"
                    checked={cancelReason === reason}
                    onChange={() => setCancelReason(reason)}
                    className="accent-[#F95C4B]"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            {cancelError && (
              <div className="p-3 bg-red-50/75 backdrop-blur-xl rounded-2xl text-xs font-medium text-red-700">
                {cancelError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => { setIsCancelModalOpen(false); setCancelError(null); }}
                className="px-4 py-2 glass-btn-secondary rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Keep Ride
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleCancelRide}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
