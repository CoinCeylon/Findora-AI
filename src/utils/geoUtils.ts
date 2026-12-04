/**
 * Findora AI: Geographic & Distance Utilities
 * Calculates physical distances using the Haversine formula on Earth's spherical model (R = 6371 km).
 * Handles coordinate ordering (lat, lng), boundaries, units, and missing coordinates.
 */
import { Store, UserLocation } from '../types';

/**
 * Calculates great-circle distance between two points in kilometers.
 * Validates coordinate ranges: latitude in [-90, 90], longitude in [-180, 180].
 * Returns null if any coordinate is missing, null, undefined, or NaN.
 */
export const calculateDistanceKm = (
  lat1: number | null | undefined,
  lon1: number | null | undefined,
  lat2: number | null | undefined,
  lon2: number | null | undefined
): number | null => {
  if (
    lat1 === null || lat1 === undefined || isNaN(lat1) ||
    lon1 === null || lon1 === undefined || isNaN(lon1) ||
    lat2 === null || lat2 === undefined || isNaN(lat2) ||
    lon2 === null || lon2 === undefined || isNaN(lon2)
  ) {
    return null;
  }

  // Strict coordinate boundary validation
  if (lat1 < -90 || lat1 > 90 || lat2 < -90 || lat2 > 90) return null;
  if (lon1 < -180 || lon1 > 180 || lon2 < -180 || lon2 > 180) return null;

  // Haversine formula
  const R = 6371; // Earth's mean radius in kilometers
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  return Math.round(distance * 100) / 100; // Round to 2 decimal places
};

/**
 * Formats a distance in kilometers into a clean human-readable string.
 * Example: 0.45 km -> "450 m", 2.34 km -> "2.3 km".
 */
export const formatDistance = (distanceKm: number | null | undefined): string => {
  if (distanceKm === null || distanceKm === undefined || isNaN(distanceKm) || distanceKm < 0) {
    return '';
  }
  if (distanceKm < 1) {
    const meters = Math.round(distanceKm * 1000);
    return `${meters} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
};

/**
 * Extracts valid latitude and longitude from a Store object.
 */
export const getStoreCoordinates = (store?: Store | null): { lat: number; lng: number } | null => {
  if (!store) return null;
  const lat = store.latitude 
    ?? store.location?.latitude 
    ?? store.location?.geoCoords?.lat 
    ?? (store as any).geo_lat 
    ?? (store as any).geoLat;

  const lng = store.longitude 
    ?? store.location?.longitude 
    ?? store.location?.geoCoords?.lng 
    ?? (store as any).geo_lng 
    ?? (store as any).geoLng;

  if (typeof lat === 'number' && !isNaN(lat) && typeof lng === 'number' && !isNaN(lng)) {
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }
  return null;
};

export interface StoreServiceEligibility {
  isEligible: boolean;
  distanceKm: number | null;
  radiusKm: number;
  reason: string;
  explanation: string;
}

/**
 * Extracts valid latitude and longitude from a UserLocation object.
 */
export const getCustomerCoordinates = (location?: UserLocation | null): { lat: number; lng: number } | null => {
  if (!location) return null;
  const lat = location.latitude ?? (location as any).geoCoords?.lat;
  const lng = location.longitude ?? (location as any).geoCoords?.lng;

  if (typeof lat === 'number' && !isNaN(lat) && typeof lng === 'number' && !isNaN(lng)) {
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }
  return null;
};

/**
 * Calculates physical distance between a Store and a customer UserLocation.
 * Returns null if either store or customer coordinates are not available.
 */
export const getStoreDistanceToCustomer = (store: Store, location: UserLocation): number | null => {
  const storeCoords = getStoreCoordinates(store);
  const custCoords = getCustomerCoordinates(location);

  if (!storeCoords || !custCoords) {
    return null;
  }

  return calculateDistanceKm(custCoords.lat, custCoords.lng, storeCoords.lat, storeCoords.lng);
};

/**
 * Determines whether a store can physically serve a customer location
 * within the configured discovery radius (defaults to 3.0 km) or its service area.
 */
export const isStoreServingLocation = (
  store: Store, 
  location: UserLocation,
  radiusKm = 3.0
): StoreServiceEligibility => {
  if (store.status !== 'approved') {
    return {
      isEligible: false,
      distanceKm: null,
      radiusKm,
      reason: 'store_not_approved',
      explanation: `Store "${store.name}" is pending approval or suspended.`
    };
  }

  const dist = getStoreDistanceToCustomer(store, location);
  if (dist !== null) {
    const isEligible = dist <= radiusKm;
    return {
      isEligible,
      distanceKm: dist,
      radiusKm,
      reason: isEligible ? 'within_radius' : 'outside_radius',
      explanation: isEligible
        ? `Store is ${formatDistance(dist)} away (within ${radiusKm} km radius).`
        : `Store is ${formatDistance(dist)} away, which exceeds the ${radiusKm} km radius.`
    };
  }

  return {
    isEligible: false,
    distanceKm: null,
    radiusKm,
    reason: 'missing_location',
    explanation: 'Delivery coordinates or city are missing.'
  };
};
