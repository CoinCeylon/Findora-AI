import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  MapPin, 
  Navigation, 
  Phone, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  RefreshCw, 
  Loader2, 
  User, 
  Power,
  Compass,
  ArrowLeft,
  Settings,
  Shield,
  Radio,
  Crosshair,
  WifiOff,
  LocateOff
} from 'lucide-react';
import { APIProvider, Map, AdvancedMarker, Pin } from '@vis.gl/react-google-maps';
import { useApp } from '../context/AppContext';
import { VehicleCategory, DriverProfile, RideBooking, RideStatus } from '../types';
import { GoogleMapsRoutePolyline } from './GoogleMapsRoutePolyline';
import { AnimatedDriverMarker } from './AnimatedDriverMarker';
import { RideVehicleIcon, canonicalizeVehicleCategory, getVehicleCategoryMeta } from './RideVehicleIcon';
import { getSupabaseClient } from '../utils/supabaseClient';
import { sanitizeUserErrorMessage } from '../utils/safeErrorMessages';

const VEHICLE_CATEGORIES: { id: VehicleCategory; label: string; desc: string }[] = [
  { id: 'tuktuk', label: 'Tuk-Tuk (Three-Wheeler)', desc: 'Up to 3 passengers' },
  { id: 'bike', label: 'Motorbike', desc: 'Solo commuter quick transit' },
  { id: 'compact', label: 'Compact Hatchback', desc: 'Air-conditioned 4-passenger' },
  { id: 'sedan', label: 'Comfort Sedan', desc: 'Executive saloon car' },
  { id: 'van', label: 'Van / XL Group', desc: 'Spacious transport up to 8 passengers' },
];

interface DriverDashboardViewProps {
  onBack?: () => void;
}

export const DriverDashboardView: React.FC<DriverDashboardViewProps> = ({ onBack }) => {
  const { currentUser, setActiveView, formatPrice } = useApp();

  const [driverProfile, setDriverProfile] = useState<DriverProfile | null>(null);
  const [activeRide, setActiveRide] = useState<RideBooking | null>(null);
  const [incomingRequests, setIncomingRequests] = useState<RideBooking[]>([]);
  const [completedRides, setCompletedRides] = useState<RideBooking[]>([]);

  // Flags & status
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isTogglingOnline, setIsTogglingOnline] = useState<boolean>(false);
  const [isSavingVehicle, setIsSavingVehicle] = useState<boolean>(false);
  const [isAcceptingId, setIsAcceptingId] = useState<string | null>(null);
  const [isDecliningId, setIsDecliningId] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Vehicle Profile Edit State
  const [vehicleCategory, setVehicleCategory] = useState<VehicleCategory>('tuktuk');
  const [vehicleMake, setVehicleMake] = useState<string>('');
  const [vehicleModel, setVehicleModel] = useState<string>('');
  const [vehiclePlate, setVehiclePlate] = useState<string>('');
  const [vehicleColor, setVehicleColor] = useState<string>('');
  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState<boolean>(false);

  // Cancellation Modal
  const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false);
  const [cancellationReason, setCancellationReason] = useState<string>('Passenger not reachable');

  // Real GPS Coordinates & permission/network states (gated by Online or active ride)
  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [currentBearing, setCurrentBearing] = useState<number | undefined>(undefined);
  const [currentSpeed, setCurrentSpeed] = useState<number | undefined>(undefined);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [lastLocationSync, setLastLocationSync] = useState<Date | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'sharing' | 'permission_denied' | 'unavailable'>('idle');
  const [gpsErrorDetail, setGpsErrorDetail] = useState<string | null>(null);
  const [isOnlineNetwork, setIsOnlineNetwork] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [recenterSignal, setRecenterSignal] = useState<number>(0);
  const [liveRouteInfo, setLiveRouteInfo] = useState<{ distanceKm: number; durationMins: number; provider?: string } | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const activeRideRef = useRef<RideBooking | null>(null);
  activeRideRef.current = activeRide;

  // Active view tab inside driver dashboard: 'console' | 'trips' | 'settings'
  const [driverTab, setDriverTab] = useState<'console' | 'trips' | 'settings'>('console');

  // Google Maps API Key & Map ID (DEMO_MAP_ID required when Cloud Map ID absent for AdvancedMarkerElement)
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '') as string;
  const mapsMapId = ((import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || '') as string).trim() || 'DEMO_MAP_ID';

  // Strict approved driver check: NEVER allow Master Admin, Approvers, Store Admins, Customers, or unapproved drivers
  const isApprovedDriver = Boolean(
    currentUser &&
    !currentUser.isMasterAdmin &&
    !currentUser.isPlatformApprover &&
    currentUser.approvalStatus === 'approved' &&
    (currentUser.accountType === 'driver' ||
      (currentUser.accountType === 'service_provider' && String(currentUser.providerType || '').toLowerCase() === 'driver'))
  );

  // Supabase JWT Auth helper
  const getAuthHeader = useCallback(async (): Promise<Record<string, string>> => {
    const client = getSupabaseClient();
    const { data } = client ? await client.auth.getSession() : { data: { session: null } };
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (data.session?.access_token) {
      headers['Authorization'] = `Bearer ${data.session.access_token}`;
    }
    return headers;
  }, []);

  const sendDriverLocationToServer = useCallback(async (payload: {
    lat?: number;
    lng?: number;
    bearing?: number;
    speed?: number;
    rideId?: string;
    gpsStatus: 'sharing' | 'permission_denied' | 'unavailable' | 'paused';
    gpsError?: string;
  }) => {
    try {
      const headers = await getAuthHeader();
      if (!headers.Authorization) return;
      const res = await fetch('/api/rides/driver/location', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.success && payload.gpsStatus === 'sharing') {
          setLastLocationSync(new Date());
        }
      }
    } catch (_e) {
      // Transient offline failure; recovery handler flushes when back online
    }
  }, [getAuthHeader]);

  // 1. Fetch Driver Profile & Active Ride
  const fetchDriverState = useCallback(async () => {
    if (!isApprovedDriver) {
      setIsLoading(false);
      return;
    }
    try {
      const headers = await getAuthHeader();
      if (!headers.Authorization) {
        setIsLoading(false);
        return;
      }
      const [profileRes, activeRes, historyRes] = await Promise.all([
        fetch('/api/rides/driver/profile', { headers }),
        fetch('/api/rides/active', { headers }),
        fetch('/api/rides/history', { headers })
      ]);

      if (profileRes.ok) {
        const pData = await profileRes.json();
        if (pData.success && pData.profile) {
          setError(null);
          setDriverProfile(pData.profile);
          const cleanCat =
            canonicalizeVehicleCategory(pData.profile.vehicleCategory || pData.profile.vehicleDetails?.category) ||
            'tuktuk';
          setVehicleCategory(cleanCat);
          setVehicleMake(pData.profile.vehicleMake || pData.profile.vehicleDetails?.make || '');
          setVehicleModel(pData.profile.vehicleModel || pData.profile.vehicleDetails?.model || '');
          setVehiclePlate(pData.profile.vehiclePlate || pData.profile.vehicleDetails?.licensePlate || pData.profile.vehicleDetails?.plate || '');
          setVehicleColor(pData.profile.vehicleColor || pData.profile.vehicleDetails?.color || '');

          if (Number.isFinite(pData.profile.currentLat) && Number.isFinite(pData.profile.currentLng)) {
            setCurrentCoords({ lat: pData.profile.currentLat, lng: pData.profile.currentLng });
          }
        } else {
          setError(sanitizeUserErrorMessage(pData?.error, 'Unable to load your driver console right now. Please try again.'));
        }
      } else {
        const errJson = await profileRes.json().catch(() => ({}));
        setError(sanitizeUserErrorMessage(errJson?.error, 'Unable to load your driver console right now. Please try again.'));
      }

      if (activeRes.ok) {
        const aData = await activeRes.json();
        if (aData.success && aData.ride) {
          setActiveRide(aData.ride);
        } else {
          setActiveRide(null);
          setLiveRouteInfo(null);
        }
      }

      if (historyRes.ok) {
        const hData = await historyRes.json();
        if (hData.success && Array.isArray(hData.rides)) {
          setCompletedRides(hData.rides);
        }
      }
    } catch (err: any) {
      console.warn('Error fetching driver state:', err);
      setError(sanitizeUserErrorMessage(err?.message, 'Unable to load your driver console right now. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  }, [getAuthHeader, isApprovedDriver]);

  // 2. Fetch Incoming Requests if Online and not in an active ride
  const fetchIncomingRequests = useCallback(async () => {
    if (!isApprovedDriver || !driverProfile?.isOnline || activeRide) {
      setIncomingRequests([]);
      return;
    }
    try {
      const headers = await getAuthHeader();
      if (!headers.Authorization) return;
      const coordsQuery = currentCoords ? `?lat=${currentCoords.lat}&lng=${currentCoords.lng}` : '';
      const res = await fetch(`/api/rides/driver/requests${coordsQuery}`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.requests)) {
          setIncomingRequests(data.requests);
        }
      }
    } catch (err) {
      console.warn('Error fetching ride requests:', err);
    }
  }, [isApprovedDriver, driverProfile?.isOnline, activeRide, currentCoords, getAuthHeader]);

  const isRideActive = Boolean(
    activeRide && ['accepted', 'driver_arriving', 'arrived', 'in_progress'].includes(activeRide.status)
  );

  // Explicit on-demand GPS retry / foreground flush
  const flushFreshPosition = useCallback(() => {
    if (!isApprovedDriver || (!driverProfile?.isOnline && !activeRideRef.current)) return;
    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      setGpsErrorDetail('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const heading = pos.coords.heading != null && !isNaN(pos.coords.heading) ? pos.coords.heading : undefined;
        const speed = pos.coords.speed != null && !isNaN(pos.coords.speed) ? Math.round(pos.coords.speed * 3.6) : undefined;
        setCurrentCoords({ lat, lng });
        setCurrentBearing(heading);
        setCurrentSpeed(speed);
        setGpsAccuracyMeters(pos.coords.accuracy ?? null);
        setGpsStatus('sharing');
        setGpsErrorDetail(null);
        void sendDriverLocationToServer({
          lat,
          lng,
          bearing: heading,
          speed,
          rideId: activeRideRef.current?.id,
          gpsStatus: 'sharing'
        });
      },
      (err) => {
        const denied = err.code === 1;
        const status = denied ? 'permission_denied' : 'unavailable';
        const detail = denied
          ? 'Location permission denied. Enable GPS permission in browser settings to share live tracking.'
          : 'GPS signal temporarily unavailable. Make sure device location is turned on.';
        setGpsStatus(status);
        setGpsErrorDetail(detail);
        if (activeRideRef.current?.id) {
          void sendDriverLocationToServer({
            rideId: activeRideRef.current.id,
            gpsStatus: status,
            gpsError: detail
          });
        }
      },
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 10000 }
    );
  }, [isApprovedDriver, driverProfile?.isOnline, sendDriverLocationToServer]);

  useEffect(() => {
    fetchDriverState();
  }, [fetchDriverState]);

  // Network online/offline + visibility foreground recovery
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setIsOnlineNetwork(true);
      if (isApprovedDriver) {
        void fetchDriverState();
        void fetchIncomingRequests();
        flushFreshPosition();
      }
    };
    const handleOffline = () => {
      setIsOnlineNetwork(false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && isApprovedDriver) {
        void fetchDriverState();
        void fetchIncomingRequests();
        flushFreshPosition();
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isApprovedDriver, fetchDriverState, fetchIncomingRequests, flushFreshPosition]);

  // Periodic polling for incoming requests and active ride updates
  useEffect(() => {
    if (!isApprovedDriver) return;
    fetchIncomingRequests();
    const interval = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetchIncomingRequests();
      if (activeRideRef.current) {
        const headers = await getAuthHeader();
        if (!headers.Authorization) return;
        fetch('/api/rides/active', { headers })
          .then(res => res.json())
          .then(data => {
            if (data.success && data.ride) {
              setActiveRide(data.ride);
            } else if (data.success && !data.ride && activeRideRef.current) {
              setActiveRide(null);
              setLiveRouteInfo(null);
              setNotice('Your active trip ended or was cancelled.');
              void fetchDriverState();
            }
          })
          .catch(() => {});
      }
    }, 3500);

    return () => clearInterval(interval);
  }, [isApprovedDriver, fetchIncomingRequests, fetchDriverState, getAuthHeader]);

  // 3. Location permission gating: ONLY request geolocation when approved driver is ONLINE or has an active ride
  useEffect(() => {
    if (!isApprovedDriver || (!driverProfile?.isOnline && !isRideActive)) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsStatus('idle');
      setGpsErrorDetail(null);
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      setGpsErrorDetail('Geolocation is not supported in this browser.');
      if (activeRideRef.current?.id) {
        void sendDriverLocationToServer({
          rideId: activeRideRef.current.id,
          gpsStatus: 'unavailable',
          gpsError: 'Driver browser does not support geolocation.'
        });
      }
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        if (!driverProfile?.isOnline && !activeRideRef.current) return;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const heading = pos.coords.heading != null && !isNaN(pos.coords.heading) ? pos.coords.heading : undefined;
        const speed = pos.coords.speed != null && !isNaN(pos.coords.speed) ? Math.round(pos.coords.speed * 3.6) : undefined;
        const accuracy = pos.coords.accuracy ?? null;

        setCurrentCoords({ lat, lng });
        setCurrentBearing(heading);
        setCurrentSpeed(speed);
        setGpsAccuracyMeters(accuracy);
        setGpsStatus('sharing');
        setGpsErrorDetail(null);

        await sendDriverLocationToServer({
          lat,
          lng,
          bearing: heading,
          speed,
          rideId: activeRideRef.current?.id,
          gpsStatus: 'sharing'
        });
      },
      (err) => {
        console.warn('Driver geolocation error:', err.message);
        const denied = err.code === 1;
        const nextStatus = denied ? 'permission_denied' : 'unavailable';
        const detail = denied
          ? 'Location permission denied. Enable GPS permissions in browser settings to share your location.'
          : 'Location signal unavailable. Checking GPS connection…';
        setGpsStatus(nextStatus);
        setGpsErrorDetail(detail);
        if (activeRideRef.current?.id) {
          void sendDriverLocationToServer({
            rideId: activeRideRef.current.id,
            gpsStatus: nextStatus,
            gpsError: detail
          });
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
    );

    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isApprovedDriver, driverProfile?.isOnline, isRideActive, activeRide?.id, sendDriverLocationToServer]);

  // 4. Toggle Online / Offline with explicit GPS permission handling
  const handleToggleOnline = async () => {
    if (!isApprovedDriver) {
      setError('Your driver profile must be verified and approved before going online.');
      return;
    }

    const nextState = !driverProfile?.isOnline;
    if (nextState && !(driverProfile?.vehiclePlate || vehiclePlate).trim()) {
      setError('Please enter and save your vehicle license plate before going online.');
      setIsVehicleModalOpen(true);
      return;
    }
    setIsTogglingOnline(true);
    setError(null);
    setNotice(null);

    // If turning online and we do not have coordinates yet, request current position first
    let initialLat = currentCoords?.lat;
    let initialLng = currentCoords?.lng;

    if (nextState && 'geolocation' in navigator) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 10000
          });
        });
        initialLat = pos.coords.latitude;
        initialLng = pos.coords.longitude;
        setCurrentCoords({ lat: initialLat, lng: initialLng });
        setGpsAccuracyMeters(pos.coords.accuracy ?? null);
        setGpsStatus('sharing');
        setGpsErrorDetail(null);
        setLastLocationSync(new Date());
      } catch (geoErr: any) {
        if (geoErr.code === 1) { // PERMISSION_DENIED
          const deniedMsg = 'Location permission denied. Please allow GPS access in your browser settings to go online and share live tracking.';
          setGpsStatus('permission_denied');
          setGpsErrorDetail(deniedMsg);
          setError(deniedMsg);
          setIsTogglingOnline(false);
          return;
        }
        setGpsStatus('unavailable');
        setGpsErrorDetail('GPS fix unavailable right now. Retrying automatically in background.');
        console.warn('Initial geolocation warning:', geoErr.message);
      }
    }

    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/rides/driver/toggle-online', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          isOnline: nextState,
          lat: initialLat,
          lng: initialLng
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update online status.');
      }

      setDriverProfile(data.profile);
      setNotice(nextState ? 'You are now ONLINE. Searching for nearby passenger requests...' : 'You are now OFFLINE. GPS location sharing stopped.');
      if (nextState) {
        fetchIncomingRequests();
      } else {
        setIncomingRequests([]);
        setGpsStatus('idle');
        setGpsErrorDetail(null);
        setCurrentCoords(null);
        setLastLocationSync(null);
        if (watchIdRef.current !== null && 'geolocation' in navigator) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
      }
    } catch (err: any) {
      setError(err.message || 'Error updating status');
    } finally {
      setIsTogglingOnline(false);
    }
  };

  // 5. Save Vehicle Details
  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingVehicle(true);
    setError(null);
    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/rides/driver/profile', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          category: vehicleCategory,
          make: vehicleMake,
          model: vehicleModel,
          licensePlate: vehiclePlate,
          color: vehicleColor
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not save vehicle details');
      }

      setDriverProfile(data.profile);
      setIsVehicleModalOpen(false);
      setNotice('Vehicle specifications updated successfully!');
    } catch (err: any) {
      setError(err.message || 'Failed to update vehicle');
    } finally {
      setIsSavingVehicle(false);
    }
  };

  // 6. Accept Ride Request (Atomic check)
  const handleAcceptRide = async (rideId: string) => {
    setIsAcceptingId(rideId);
    setError(null);
    setNotice(null);

    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/rides/driver/accept', {
        method: 'POST',
        headers,
        body: JSON.stringify({ rideId })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 409) {
          throw new Error('This ride was already claimed by another driver.');
        }
        throw new Error(data.error || 'Could not accept ride request');
      }

      setActiveRide(data.ride);
      setIncomingRequests(prev => prev.filter(r => r.id !== rideId));
      setNotice('Ride accepted! Follow the route to pickup point.');
    } catch (err: any) {
      setError(err.message || 'Error accepting ride');
      fetchIncomingRequests();
    } finally {
      setIsAcceptingId(null);
    }
  };

  // 7. Decline Ride Request
  const handleDeclineRide = async (rideId: string) => {
    setIsDecliningId(rideId);
    try {
      const headers = await getAuthHeader();
      await fetch('/api/rides/driver/decline', {
        method: 'POST',
        headers,
        body: JSON.stringify({ rideId })
      });
      // Remove from local list immediately
      setIncomingRequests(prev => prev.filter(r => r.id !== rideId));
    } catch (_e) {
      setIncomingRequests(prev => prev.filter(r => r.id !== rideId));
    } finally {
      setIsDecliningId(null);
    }
  };

  // 8. Progress Trip Status (Sequential state machine)
  const handleUpdateTripStatus = async (nextStatus: RideStatus) => {
    if (!activeRide) return;
    setIsUpdatingStatus(true);
    setError(null);

    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/rides/driver/update-status', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          rideId: activeRide.id,
          status: nextStatus
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not update ride status');
      }

      if (nextStatus === 'completed') {
        activeRideRef.current = null;
        setNotice(`Trip completed! Live GPS sharing stopped. Collected ${formatPrice(activeRide.actualFare || activeRide.estimatedFare, activeRide.currency || 'LKR')}.`);
        setActiveRide(null);
        setLiveRouteInfo(null);
        if (!driverProfile?.isOnline) {
          setGpsStatus('idle');
          setGpsErrorDetail(null);
          setCurrentCoords(null);
        }
        fetchDriverState();
      } else {
        setActiveRide(data.ride);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to update trip progress');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // 9. Cancel Active Ride
  const handleCancelTrip = async () => {
    if (!activeRide) return;
    setIsUpdatingStatus(true);
    setError(null);

    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/rides/cancel', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          rideId: activeRide.id,
          reason: cancellationReason
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not cancel ride');
      }

      activeRideRef.current = null;
      setIsCancelModalOpen(false);
      setActiveRide(null);
      setLiveRouteInfo(null);
      if (!driverProfile?.isOnline) {
        setGpsStatus('idle');
        setGpsErrorDetail(null);
        setCurrentCoords(null);
      }
      setNotice('Ride has been cancelled. Trip location sharing stopped.');
      fetchDriverState();
    } catch (err: any) {
      setError(err.message || 'Error cancelling ride');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Calculate earnings
  const completedTripsList = completedRides.filter(r => r.status === 'completed');
  const totalEarnings = completedTripsList.reduce((sum, r) => sum + (r.actualFare || r.estimatedFare || 0), 0);

  // Map center coordinates for active trip
  const mapCenter = activeRide
    ? { lat: currentCoords?.lat || activeRide.pickupLat, lng: currentCoords?.lng || activeRide.pickupLng }
    : (currentCoords || { lat: 7.8731, lng: 80.7718 });

  if (!isApprovedDriver) {
    const isDriverApplicant =
      currentUser?.accountType === 'driver' ||
      (currentUser?.accountType === 'service_provider' && String(currentUser?.providerType || '').toLowerCase() === 'driver');
    return (
      <div className="max-w-xl mx-auto my-12 findora-glass rounded-3xl p-8 text-center space-y-5 text-[#31372B]">
        <div className="w-14 h-14 rounded-2xl glass-surface flex items-center justify-center mx-auto text-[#C93B2B]">
          <Shield className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <span className="text-xs font-semibold text-[#C93B2B]">Driver Mode Restricted</span>
          <h1 className="font-editorial text-2xl font-semibold text-[#31372B]">
            {isDriverApplicant ? 'Driver Account Verification Required' : 'Approved Driver Account Required'}
          </h1>
          <p className="text-xs text-[#5C6355] leading-relaxed max-w-md mx-auto">
            {!currentUser
              ? 'Please sign in with an approved Findora driver account to go online, accept rides, and manage trips.'
              : isDriverApplicant
              ? 'Your driver onboarding application has not been approved yet. Driver Mode unlocks automatically once your license and vehicle details are verified.'
              : 'Driver Mode is reserved exclusively for verified driver accounts. Other merchant, service provider, approver, and Master Admin accounts cannot access Driver Mode.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {!currentUser ? (
            <button
              type="button"
              onClick={() => setActiveView('sign_in')}
              className="findora-btn-coral min-h-10 px-5 py-2 text-white rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          ) : isDriverApplicant ? (
            <button
              type="button"
              onClick={() => setActiveView('pending_approval')}
              className="findora-btn-coral min-h-10 px-5 py-2 text-white rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              View Verification Status
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => (onBack ? onBack() : setActiveView('home'))}
            className="glass-btn-secondary min-h-10 px-4 py-2 text-[#31372B] rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Return to Marketplace
          </button>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center findora-glass rounded-3xl space-y-3 my-8">
        <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#C93B2B]" />
        <p className="text-xs font-semibold text-[#5C6355]">Connecting to Findora Driver Console…</p>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 text-[#31372B] space-y-4 sm:space-y-6">
      {/* Top Header Command Bar */}
      <div className="findora-glass-dark text-[#FAF7EE] rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (onBack) onBack();
                else setActiveView('rides');
              }}
              className="p-2.5 bg-white/10 hover:bg-white/20 text-[#FAF7EE] rounded-xl transition-colors cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-xs text-[#FAF7EE]/75 flex-wrap">
                <span className="font-semibold text-[#F95C4B]">Findora Mobility</span>
                <span aria-hidden="true">·</span>
                <span>Driver Console</span>
                {driverProfile?.driverCode && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[#FAF7EE]/90 font-semibold">
                      {driverProfile.driverCode}
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight text-white mt-0.5">
                {driverProfile?.driverName || currentUser?.name || 'Driver Console'}
              </h1>
            </div>
          </div>

          {/* Go Online / Go Offline Master Switch */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsVehicleModalOpen(true)}
              className="min-h-10 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-[#FAF7EE] text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Vehicle</span>
            </button>

            <button
              type="button"
              onClick={handleToggleOnline}
              disabled={isTogglingOnline || !isApprovedDriver}
              className={`min-h-10 px-5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50 whitespace-nowrap shrink-0 ${
                driverProfile?.isOnline
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {isTogglingOnline ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Power className="w-4 h-4" />
              )}
              <span>{driverProfile?.isOnline ? 'Go Offline' : 'Go Online'}</span>
            </button>
          </div>
        </div>

        {/* Status ticker & GPS broadcast indicators */}
        <div className="pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                driverProfile?.isOnline || isRideActive ? 'bg-emerald-400 animate-pulse' : 'bg-white/30'
              }`} />
              <span className="font-semibold text-[#FAF7EE]/95">
                {isRideActive
                  ? 'Active trip — location shared with passenger'
                  : driverProfile?.isOnline
                  ? 'Online & accepting rides'
                  : 'Offline — location sharing paused'}
              </span>
            </div>

            {(driverProfile?.isOnline || isRideActive) && (
              <div className="flex items-center gap-1.5 text-[#FAF7EE]/80 font-mono tabular-nums text-[11px]">
                <Radio className={`w-3.5 h-3.5 ${
                  gpsStatus === 'permission_denied'
                    ? 'text-rose-400'
                    : gpsStatus === 'unavailable'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`} />
                <span>
                  {gpsStatus === 'permission_denied'
                    ? 'GPS: Permission denied'
                    : gpsStatus === 'unavailable'
                    ? 'GPS: Unavailable'
                    : currentCoords
                    ? `GPS: ±${gpsAccuracyMeters ? Math.round(gpsAccuracyMeters) : 5}m${lastLocationSync ? '' : ' (cached)'}`
                    : 'GPS: Detecting…'}
                  {currentSpeed != null && currentSpeed > 0 && gpsStatus === 'sharing' ? ` · ${currentSpeed} km/h` : ''}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 text-[#FAF7EE]/75 text-xs">
            <span className="flex items-center gap-1.5">
              <RideVehicleIcon category={driverProfile?.vehicleCategory || vehicleCategory} className="w-4 h-4 text-[#F95C4B]" />
              <strong className="text-white capitalize">
                {[driverProfile?.vehicleMake, driverProfile?.vehicleModel].filter(Boolean).join(' ') || 'Vehicle'}{' '}
                {driverProfile?.vehiclePlate ? `(${driverProfile.vehiclePlate})` : ''}
              </strong>
            </span>
            <span>
              Class: <strong className="text-white">{getVehicleCategoryMeta(driverProfile?.vehicleCategory || vehicleCategory).shortLabel}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Network Offline / Honest GPS Error Banners */}
      {!isOnlineNetwork && (
        <div role="status" className="p-3.5 bg-amber-500/12 rounded-2xl text-xs text-amber-900 flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0 text-amber-700" />
          <span>Network connection offline. Live GPS sync will flush automatically when reconnected.</span>
        </div>
      )}

      {(driverProfile?.isOnline || isRideActive) && (gpsStatus === 'permission_denied' || gpsStatus === 'unavailable') && (
        <div
          role="alert"
          className={`p-3.5 rounded-2xl text-xs flex flex-wrap items-center justify-between gap-2 ${
            gpsStatus === 'permission_denied'
              ? 'bg-red-500/10 text-red-900'
              : 'bg-amber-500/12 text-amber-900'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            <LocateOff className={`w-4 h-4 shrink-0 ${gpsStatus === 'permission_denied' ? 'text-red-600' : 'text-amber-700'}`} />
            <span>{gpsErrorDetail || 'GPS location could not be verified right now.'}</span>
          </span>
          <button
            type="button"
            onClick={flushFreshPosition}
            className="glass-btn-secondary min-h-9 px-3 py-1 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            Retry GPS
          </button>
        </div>
      )}

      {/* Notices */}
      {notice && (
        <div className="p-3.5 bg-emerald-500/12 rounded-2xl text-xs text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-emerald-950 font-bold ml-2 cursor-pointer">×</button>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3.5 bg-red-500/10 rounded-2xl text-xs text-red-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            {error}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchDriverState()}
              className="glass-btn-secondary px-2.5 py-1 rounded-lg text-xs font-semibold text-red-900 cursor-pointer whitespace-nowrap shrink-0"
            >
              Retry
            </button>
            <button type="button" onClick={() => setError(null)} className="text-red-950 font-bold ml-1 cursor-pointer">×</button>
          </div>
        </div>
      )}

      {/* Navigation tabs inside driver dashboard */}
      <div className="inline-flex items-center gap-1.5 bg-[#F6F4F1]/45 backdrop-blur-xl rounded-2xl p-1.5 text-xs font-semibold overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setDriverTab('console')}
          className={`min-h-[38px] px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            driverTab === 'console'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          Active Console
        </button>
        <button
          type="button"
          onClick={() => setDriverTab('trips')}
          className={`min-h-[38px] px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
            driverTab === 'trips'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          Trip History ({completedTripsList.length})
        </button>
        <button
          type="button"
          onClick={() => setDriverTab('settings')}
          className={`min-h-[38px] px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            driverTab === 'settings'
              ? 'findora-btn-obsidian text-[#FAF7EE] shadow-sm font-bold'
              : 'text-[#5C6355] hover:text-[#31372B] hover:bg-[#FAF7EE]/45'
          }`}
        >
          Driver Profile &amp; Vehicle
        </button>
      </div>

      {driverTab === 'trips' ? (
        /* Driver Completed Trips Tab */
        <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-editorial text-lg font-semibold text-[#31372B]">Past Trips &amp; Earnings</h2>
            <div className="text-xs font-bold text-emerald-700 font-mono tabular-nums">
              Total Earnings: {formatPrice(totalEarnings, 'LKR')}
            </div>
          </div>

          {completedRides.length === 0 ? (
            <div className="py-12 text-center text-[#5C6355] text-xs space-y-2">
              <div className="w-12 h-12 rounded-2xl glass-surface text-[#C93B2B] flex items-center justify-center mx-auto">
                <RideVehicleIcon category={driverProfile?.vehicleCategory || vehicleCategory} className="w-6 h-6" />
              </div>
              <p className="font-semibold text-[#31372B]">No completed trips yet</p>
              <p>Go online to receive passenger requests and build your trip history.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {completedRides.map(ride => (
                <div key={ride.id} className="p-3.5 rounded-2xl bg-[#FAF7EE]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[#31372B] capitalize">{ride.vehicleCategory}</span>
                      <span aria-hidden="true" className="text-[#5C6355]">·</span>
                      <span className={`font-semibold capitalize ${
                        ride.status === 'completed' ? 'text-emerald-700' : 'text-rose-700'
                      }`}>
                        {ride.status.replace('_', ' ')}
                      </span>
                      <span aria-hidden="true" className="text-[#5C6355]">·</span>
                      <span className="text-[#5C6355] font-mono tabular-nums">
                        {new Date(ride.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-[#5C6355] mt-1 truncate max-w-md">
                      {ride.pickupAddress} → {ride.dropoffAddress}
                    </p>
                    <p className="text-[11px] text-[#C93B2B] font-medium mt-0.5">Passenger: {ride.customerName}</p>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-[#31372B] font-mono tabular-nums text-sm">
                      {formatPrice(ride.actualFare || ride.estimatedFare, ride.currency || 'LKR')}
                    </div>
                    <div className="text-[#5C6355] font-mono tabular-nums text-[11px]">{ride.estimatedDistanceKm} km</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : driverTab === 'settings' ? (
        /* Driver Profile & Vehicle Settings */
        <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-5">
          <h2 className="font-editorial text-lg font-semibold text-[#31372B]">Vehicle &amp; Driver Specifications</h2>
          <form onSubmit={handleSaveVehicle} className="space-y-4 max-w-2xl">
            <div>
              <label className="text-xs font-bold text-[#31372B] block mb-2">Vehicle Category</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {VEHICLE_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setVehicleCategory(cat.id)}
                    className={`p-3 rounded-2xl text-left cursor-pointer transition-all ${
                      vehicleCategory === cat.id
                        ? 'bg-[#F95C4B]/12 shadow-[0_0_0_2px_#F95C4B]'
                        : 'bg-[#FAF7EE]/60 hover:bg-[#FAF7EE]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        vehicleCategory === cat.id ? 'bg-[#F95C4B] text-white' : 'bg-[#E8DEC8]/60 text-[#31372B]'
                      }`}>
                        <RideVehicleIcon category={cat.id} className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-[#31372B]">{cat.label}</span>
                    </div>
                    <p className="text-[11px] text-[#5C6355] mt-1">{cat.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#31372B] block mb-1">Make / Brand</label>
                <input
                  type="text"
                  value={vehicleMake}
                  onChange={e => setVehicleMake(e.target.value)}
                  required
                  placeholder="e.g. Bajaj, Toyota"
                  className="glass-input w-full px-3 py-2 text-xs rounded-xl"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#31372B] block mb-1">Model</label>
                <input
                  type="text"
                  value={vehicleModel}
                  onChange={e => setVehicleModel(e.target.value)}
                  required
                  placeholder="e.g. RE 4-Stroke, Wagon R"
                  className="glass-input w-full px-3 py-2 text-xs rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#31372B] block mb-1">License Plate Number</label>
                <input
                  type="text"
                  value={vehiclePlate}
                  onChange={e => setVehiclePlate(e.target.value.toUpperCase())}
                  required
                  placeholder="e.g. WP AB-4421"
                  className="glass-input w-full px-3 py-2 text-xs rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#31372B] block mb-1">Color</label>
                <input
                  type="text"
                  value={vehicleColor}
                  onChange={e => setVehicleColor(e.target.value)}
                  required
                  placeholder="e.g. Red, Black"
                  className="glass-input w-full px-3 py-2 text-xs rounded-xl"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingVehicle}
              className="findora-btn-coral px-5 py-2.5 text-white text-xs font-bold rounded-xl cursor-pointer flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isSavingVehicle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Vehicle Settings</span>
            </button>
          </form>
        </div>
      ) : activeRide ? (
        /* ============================================================== */
        /* ACTIVE TRIP CONSOLE WITH LIVE NAVIGATION & MAP */
        /* ============================================================== */
        <div className="findora-glass-elevated rounded-3xl p-4 sm:p-6 space-y-5">
          {/* Active trip header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#C93B2B]">
                    {activeRide.status === 'accepted' && '1. Ride Accepted — Prepare to Head to Pickup'}
                    {activeRide.status === 'driver_arriving' && '2. En Route to Pickup Point'}
                    {activeRide.status === 'arrived' && '3. Arrived at Pickup — Awaiting Passenger'}
                    {activeRide.status === 'in_progress' && '4. Trip In Progress to Destination'}
                    {activeRide.status === 'completed' && 'Trip Completed'}
                  </span>
                  <span aria-hidden="true" className="text-[#5C6355]">·</span>
                  <span className="font-mono tabular-nums text-[11px] font-bold text-[#5C6355]">
                    #{activeRide.id.slice(-6).toUpperCase()}
                  </span>
                </div>
                <h2 className="font-editorial text-lg sm:text-xl font-semibold text-[#31372B] mt-0.5">
                  Passenger: {activeRide.customerName}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeRide.customerPhone && (
                <a
                  href={`tel:${activeRide.customerPhone}`}
                  className="findora-btn-coral px-3.5 py-2 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call Passenger</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(true)}
                className="px-3.5 py-2 bg-red-500/10 text-red-700 hover:bg-red-500/20 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          </div>

          {/* Customer Live GPS Status Banner */}
          {activeRide.customerShareLocation && activeRide.customerLiveLat != null && activeRide.customerLiveLng != null ? (
            <div className="p-3 bg-emerald-500/12 rounded-2xl flex items-center justify-between text-xs text-emerald-900 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span className="font-semibold">Passenger is sharing their real-time GPS location</span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-emerald-800">
                Coords: {activeRide.customerLiveLat.toFixed(4)}, {activeRide.customerLiveLng.toFixed(4)}
              </span>
            </div>
          ) : (
            <div className="p-3 glass-surface rounded-2xl flex items-center justify-between text-xs text-[#5C6355] flex-wrap gap-2">
              <span>Passenger location sharing: Standard address mode</span>
              <span className="text-[11px]">Pinpoint pickup at address</span>
            </div>
          )}

          {/* Interactive Google Map with real route and driver location */}
          <div className="h-72 sm:h-96 w-full rounded-2xl overflow-hidden relative bg-[#F6F4F1]">
            {mapsApiKey ? (
              <APIProvider apiKey={mapsApiKey} libraries={['places', 'routes', 'marker']}>
                <Map
                  style={{ width: '100%', height: '100%' }}
                  defaultCenter={mapCenter}
                  defaultZoom={14}
                  mapId={mapsMapId}
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  disableDefaultUI={false}
                >
                  {/* Pickup Pin */}
                  <AdvancedMarker position={{ lat: activeRide.pickupLat, lng: activeRide.pickupLng }} title="Pickup">
                    <Pin background="#059669" borderColor="#047857" glyphColor="#ffffff" glyph="P" />
                  </AdvancedMarker>

                  {/* Dropoff Pin */}
                  <AdvancedMarker position={{ lat: activeRide.dropoffLat, lng: activeRide.dropoffLng }} title="Dropoff">
                    <Pin background="#DC2626" borderColor="#B91C1C" glyphColor="#ffffff" glyph="D" />
                  </AdvancedMarker>

                  {/* Driver Real GPS Position Marker with smooth motion & vehicle icon */}
                  {currentCoords && gpsStatus !== 'permission_denied' && (
                    <AnimatedDriverMarker
                      position={currentCoords}
                      bearing={currentBearing}
                      driverName={driverProfile?.driverName || currentUser?.name || 'You'}
                      driverCode={driverProfile?.driverCode}
                      vehicleCategory={driverProfile?.vehicleCategory || activeRide.vehicleCategory || vehicleCategory}
                      vehiclePlate={driverProfile?.vehiclePlate}
                      locationStatus={gpsStatus === 'unavailable' ? 'unavailable' : 'sharing'}
                      isStale={gpsStatus === 'unavailable'}
                      title="Your Real GPS Location"
                    />
                  )}

                  {/* Customer live location marker if shared */}
                  {activeRide.customerShareLocation && activeRide.customerLiveLat != null && activeRide.customerLiveLng != null && (
                    <AdvancedMarker
                      position={{ lat: activeRide.customerLiveLat, lng: activeRide.customerLiveLng }}
                      title="Passenger Live Location"
                    >
                      <div className="p-1.5 bg-blue-600 text-white rounded-full shadow-md">
                        <User className="w-3.5 h-3.5" />
                      </div>
                    </AdvancedMarker>
                  )}

                  {/* Route Polyline (preserves manual pan/zoom) */}
                  <GoogleMapsRoutePolyline
                    origin={
                      currentCoords
                        ? currentCoords
                        : activeRide.status === 'in_progress'
                        ? { lat: activeRide.pickupLat, lng: activeRide.pickupLng }
                        : { lat: activeRide.driverLat ?? activeRide.pickupLat, lng: activeRide.driverLng ?? activeRide.pickupLng }
                    }
                    destination={
                      activeRide.status === 'in_progress'
                        ? { lat: activeRide.dropoffLat, lng: activeRide.dropoffLng }
                        : { lat: activeRide.pickupLat, lng: activeRide.pickupLng }
                    }
                    vehicleCategory={driverProfile?.vehicleCategory || activeRide.vehicleCategory || vehicleCategory}
                    strokeColor={activeRide.status === 'in_progress' ? '#059669' : '#F95C4B'}
                    fitKey={`${activeRide.id}:${activeRide.status === 'in_progress' ? 'trip' : 'pickup'}`}
                    recenterSignal={recenterSignal}
                    extraBoundsPoints={[
                      { lat: activeRide.pickupLat, lng: activeRide.pickupLng },
                      { lat: activeRide.dropoffLat, lng: activeRide.dropoffLng },
                      ...(currentCoords ? [currentCoords] : [])
                    ]}
                    onRouteCalculated={setLiveRouteInfo}
                  />
                </Map>

                {/* Live Route ETA / GPS Warning Chip (Top-Left) */}
                {(gpsStatus === 'permission_denied' || gpsStatus === 'unavailable') ? (
                  <div
                    role="status"
                    className={`absolute top-3 left-3 right-14 sm:right-auto sm:max-w-sm z-10 px-3 py-2 rounded-xl text-xs font-semibold shadow-md flex items-center gap-2 ${
                      gpsStatus === 'permission_denied'
                        ? 'bg-rose-600/95 text-white'
                        : 'bg-amber-500/95 text-white'
                    }`}
                  >
                    <LocateOff className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {gpsStatus === 'permission_denied' ? 'Location permission denied' : 'Location unavailable'}
                    </span>
                  </div>
                ) : liveRouteInfo ? (
                  <div className="absolute top-3 left-3 z-10 px-3 py-1.5 bg-[#FAF7EE]/85 backdrop-blur-xl rounded-xl shadow-md text-xs font-mono tabular-nums font-bold text-[#31372B]">
                    {activeRide.status === 'in_progress' ? 'To Dropoff' : 'To Pickup'}: {liveRouteInfo.distanceKm} km · ~{liveRouteInfo.durationMins} min
                  </div>
                ) : null}

                {/* Top-Right Fit Route Recenter Button */}
                <button
                  type="button"
                  onClick={() => setRecenterSignal(s => s + 1)}
                  aria-label="Fit route and markers on map"
                  title="Fit Route"
                  className="absolute top-3 right-3 z-10 min-w-[44px] min-h-[44px] px-3 py-2 bg-[#FAF7EE]/85 backdrop-blur-xl hover:bg-[#FAF7EE] text-[#31372B] rounded-xl shadow-md flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Crosshair className="w-4 h-4 text-[#C93B2B]" />
                  <span className="hidden sm:inline">Fit Route</span>
                </button>
              </APIProvider>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-[#5C6355]">
                Google Maps API configuration required for visual tracking.
              </div>
            )}
          </div>

          {/* Route details & navigation link */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 glass-surface rounded-2xl space-y-2 text-xs">
              <span className="text-[11px] font-semibold text-[#5C6355] block">Pickup Point</span>
              <p className="font-bold text-[#31372B]">{activeRide.pickupAddress}</p>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${activeRide.pickupLat},${activeRide.pickupLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#C93B2B] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Open in Google Maps Navigation</span>
              </a>
            </div>

            <div className="p-4 glass-surface rounded-2xl space-y-2 text-xs">
              <span className="text-[11px] font-semibold text-[#5C6355] block">Destination Dropoff</span>
              <p className="font-bold text-[#31372B]">{activeRide.dropoffAddress}</p>
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-[#5C6355]">Fare to Collect:</span>
                <span className="font-bold text-base text-emerald-800 font-mono tabular-nums">
                  {formatPrice(activeRide.estimatedFare, activeRide.currency || 'LKR')} ({activeRide.paymentMethod})
                </span>
              </div>
            </div>
          </div>

          {/* Action Button for the current stage */}
          <div className="pt-2">
            {activeRide.status === 'accepted' && (
              <button
                type="button"
                onClick={() => handleUpdateTripStatus('driver_arriving')}
                disabled={isUpdatingStatus}
                className="findora-btn-coral w-full py-3 px-6 rounded-2xl text-white font-bold text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isUpdatingStatus ? <Loader2 className="w-4 h-4 animate-spin" /> : <Navigation className="w-4 h-4" />}
                <span>Step 1: I am Heading to Pickup Point</span>
              </button>
            )}

            {activeRide.status === 'driver_arriving' && (
              <button
                type="button"
                onClick={() => handleUpdateTripStatus('arrived')}
                disabled={isUpdatingStatus}
                className="findora-btn-coral w-full py-3 px-6 rounded-2xl text-white font-bold text-xs sm:text-sm cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isUpdatingStatus ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
                <span>Step 2: I Have Arrived at Pickup Point</span>
              </button>
            )}

            {activeRide.status === 'arrived' && (
              <button
                type="button"
                onClick={() => handleUpdateTripStatus('in_progress')}
                disabled={isUpdatingStatus}
                className="w-full py-3 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {isUpdatingStatus ? <Loader2 className="w-4 h-4 animate-spin" /> : <RideVehicleIcon category={driverProfile?.vehicleCategory || activeRide.vehicleCategory || vehicleCategory} className="w-4 h-4" />}
                <span>Step 3: Passenger Boarded — Start Trip to Dropoff</span>
              </button>
            )}

            {activeRide.status === 'in_progress' && (
              <button
                type="button"
                onClick={() => handleUpdateTripStatus('completed')}
                disabled={isUpdatingStatus}
                className="w-full py-3 px-6 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs sm:text-sm shadow-sm cursor-pointer flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {isUpdatingStatus ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>Step 4: Arrived at Destination — Complete Trip &amp; Collect {formatPrice(activeRide.estimatedFare, activeRide.currency || 'LKR')}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        /* ============================================================== */
        /* INCOMING RIDE REQUESTS (Online Standby Deck) */
        /* ============================================================== */
        <div className="findora-glass rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Clock className="w-4 h-4 text-[#C93B2B] shrink-0" />
              <h2 className="font-editorial text-lg font-semibold text-[#31372B]">Incoming Ride Requests</h2>
              {driverProfile?.isOnline && (
                <>
                  <span aria-hidden="true" className="text-[#5C6355]">·</span>
                  <span className="text-xs font-semibold text-[#C93B2B] tabular-nums">
                    {incomingRequests.length} available
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={fetchIncomingRequests}
              disabled={isRefreshing}
              className="glass-btn-secondary px-3 py-1.5 rounded-xl text-xs font-semibold text-[#31372B] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {!driverProfile?.isOnline ? (
            <div className="p-8 text-center glass-surface rounded-2xl space-y-2.5">
              <Power className="w-8 h-8 text-[#5C6355] mx-auto opacity-55" />
              <p className="font-editorial text-base font-semibold text-[#31372B]">You are currently Offline</p>
              <p className="text-xs text-[#5C6355] max-w-sm mx-auto">
                Tap <strong className="text-emerald-700 font-semibold">Go Online</strong> above to request GPS access and start receiving passenger requests in your area.
              </p>
              <button
                type="button"
                onClick={handleToggleOnline}
                disabled={!isApprovedDriver}
                className="mt-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                Go Online Now
              </button>
            </div>
          ) : incomingRequests.length === 0 ? (
            <div className="p-8 text-center glass-surface rounded-2xl space-y-2">
              <Compass className="w-8 h-8 text-[#C93B2B] mx-auto animate-spin" />
              <p className="font-editorial text-base font-semibold text-[#31372B]">Searching for nearby ride requests…</p>
              <p className="text-xs text-[#5C6355]">
                Matching customers looking for <strong className="capitalize text-[#31372B]">{driverProfile?.vehicleCategory}</strong> rides within 25km of your real GPS position.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="glass-surface hover:bg-[#FAF7EE]/70 rounded-2xl p-4 space-y-3 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#C93B2B] flex items-center gap-1.5">
                      <RideVehicleIcon category={req.vehicleCategory} className="w-4 h-4" />
                      <span>{getVehicleCategoryMeta(req.vehicleCategory).shortLabel} Ride</span>
                    </span>
                    <span className="text-base font-bold text-emerald-800 font-mono tabular-nums">
                      {formatPrice(req.estimatedFare, req.currency || 'LKR')}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <span className="text-[11px] text-[#5C6355] block font-medium">Pickup</span>
                        <p className="font-semibold text-[#31372B] line-clamp-1">{req.pickupAddress}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Navigation className="w-3.5 h-3.5 text-[#C93B2B] shrink-0 mt-0.5" />
                      <div>
                        <span className="text-[11px] text-[#5C6355] block font-medium">Destination</span>
                        <p className="font-semibold text-[#31372B] line-clamp-1">{req.dropoffAddress}</p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between text-xs gap-2">
                    <span className="text-[#5C6355] font-mono tabular-nums">
                      {req.distanceToPickupKm != null ? `${req.distanceToPickupKm} km to pickup` : `${req.estimatedDistanceKm} km trip`}
                    </span>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDeclineRide(req.id)}
                        disabled={isDecliningId === req.id || isAcceptingId === req.id}
                        className="glass-btn-secondary px-3 py-1.5 text-[#5C6355] hover:text-[#31372B] rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {isDecliningId === req.id ? 'Declining...' : 'Decline'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAcceptRide(req.id)}
                        disabled={isAcceptingId === req.id}
                        className="findora-btn-coral px-4 py-1.5 text-white font-bold text-xs rounded-xl cursor-pointer flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {isAcceptingId === req.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Accept Ride</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Vehicle configuration modal */}
      {isVehicleModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl max-w-lg w-full p-6 space-y-4 text-[#31372B]">
            <div className="flex items-center justify-between pb-2">
              <div className="flex items-center gap-2">
                <RideVehicleIcon category={vehicleCategory} className="w-5 h-5 text-[#C93B2B]" />
                <h3 className="font-editorial text-lg font-semibold text-[#31372B]">Driver Vehicle Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsVehicleModalOpen(false)}
                aria-label="Close vehicle details"
                className="p-1.5 text-[#5C6355] hover:text-[#31372B] rounded-lg cursor-pointer"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveVehicle} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-[#31372B] block mb-1.5">Vehicle Category</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {VEHICLE_CATEGORIES.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setVehicleCategory(cat.id)}
                      className={`p-2.5 rounded-2xl text-left cursor-pointer transition-all ${
                        vehicleCategory === cat.id
                          ? 'bg-[#F95C4B]/12 shadow-[0_0_0_2px_#F95C4B]'
                          : 'bg-[#FAF7EE]/60 hover:bg-[#FAF7EE]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                          vehicleCategory === cat.id ? 'bg-[#F95C4B] text-white' : 'bg-[#E8DEC8]/60 text-[#31372B]'
                        }`}>
                          <RideVehicleIcon category={cat.id} className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-bold text-[#31372B]">{cat.label}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#31372B] block mb-1">Make</label>
                  <input
                    type="text"
                    value={vehicleMake}
                    onChange={e => setVehicleMake(e.target.value)}
                    required
                    placeholder="e.g. Bajaj, Toyota"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#31372B] block mb-1">Model</label>
                  <input
                    type="text"
                    value={vehicleModel}
                    onChange={e => setVehicleModel(e.target.value)}
                    required
                    placeholder="e.g. RE 4S, Prius"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#31372B] block mb-1">License Plate</label>
                  <input
                    type="text"
                    value={vehiclePlate}
                    onChange={e => setVehiclePlate(e.target.value.toUpperCase())}
                    required
                    placeholder="e.g. WP AB-4421"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#31372B] block mb-1">Color</label>
                  <input
                    type="text"
                    value={vehicleColor}
                    onChange={e => setVehicleColor(e.target.value)}
                    required
                    placeholder="e.g. Red, Black"
                    className="glass-input w-full px-3 py-2 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsVehicleModalOpen(false)}
                  className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold text-[#31372B] cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingVehicle}
                  className="findora-btn-coral px-5 py-2 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isSavingVehicle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Vehicle</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancellation modal */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E221A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="findora-glass-elevated rounded-3xl max-w-md w-full p-6 space-y-4 text-[#31372B]">
            <h3 className="font-editorial text-lg font-semibold text-rose-800">Cancel Active Trip</h3>
            <p className="text-xs text-[#5C6355]">
              Please select a reason. The passenger will be notified immediately and location sharing will stop.
            </p>

            <div className="space-y-2">
              {[
                'Passenger not reachable by phone',
                'Passenger requested cancellation',
                'Mechanical or vehicle issue',
                'Road blockage or severe traffic deadlock',
                'Other emergency'
              ].map(reason => (
                <label
                  key={reason}
                  className={`flex items-center gap-2.5 p-3 rounded-2xl text-xs cursor-pointer transition-colors ${
                    cancellationReason === reason
                      ? 'bg-[#F95C4B]/12 shadow-[0_0_0_2px_#F95C4B] font-bold text-[#31372B]'
                      : 'bg-[#FAF7EE]/60 text-[#5C6355] hover:bg-[#FAF7EE]'
                  }`}
                >
                  <input
                    type="radio"
                    name="cancelReason"
                    checked={cancellationReason === reason}
                    onChange={() => setCancellationReason(reason)}
                    className="accent-[#F95C4B]"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            <div className="pt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="glass-btn-secondary px-4 py-2 rounded-xl text-xs font-semibold text-[#31372B] cursor-pointer whitespace-nowrap shrink-0"
              >
                Keep Trip
              </button>
              <button
                type="button"
                onClick={handleCancelTrip}
                disabled={isUpdatingStatus}
                className="px-5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {isUpdatingStatus && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Cancellation</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
