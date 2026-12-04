import React, { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';

declare const google: any;

interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface GoogleMapsRoutePolylineProps {
  origin: LatLngLiteral;
  destination: LatLngLiteral;
  vehicleCategory?: string;
  strokeColor?: string;
  strokeWeight?: number;
  strokeOpacity?: number;
  fitBounds?: boolean;
  fitKey?: string;
  recenterSignal?: number;
  extraBoundsPoints?: LatLngLiteral[];
  onRouteCalculated?: (info: { distanceKm: number; durationMins: number; provider?: string }) => void;
}

function approxDistanceMeters(a: LatLngLiteral, b: LatLngLiteral): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export const GoogleMapsRoutePolyline: React.FC<GoogleMapsRoutePolylineProps> = ({
  origin,
  destination,
  vehicleCategory,
  strokeColor = '#F95C4B',
  strokeWeight = 5,
  strokeOpacity = 0.9,
  fitBounds = true,
  fitKey,
  recenterSignal = 0,
  extraBoundsPoints = [],
  onRouteCalculated
}) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const polylineRef = useRef<any>(null);
  const lastFetchedRef = useRef<{
    origin: LatLngLiteral;
    destination: LatLngLiteral;
    vehicleCategory?: string;
    fetchedAt: number;
    points: LatLngLiteral[];
  } | null>(null);
  const fittedKeysRef = useRef<Record<string, boolean>>({});
  const userInteractedRef = useRef<boolean>(false);
  const programmaticFitUntilRef = useRef<number>(0);
  const lastRecenterSignalRef = useRef<number>(recenterSignal);
  const onRouteCalculatedRef = useRef(onRouteCalculated);
  onRouteCalculatedRef.current = onRouteCalculated;

  // Track explicit user pan/zoom so live GPS polling never steals the camera
  useEffect(() => {
    if (!map) return;
    const dragListener = map.addListener?.('dragstart', () => {
      userInteractedRef.current = true;
    });
    const zoomListener = map.addListener?.('zoom_changed', () => {
      if (Date.now() > programmaticFitUntilRef.current) {
        userInteractedRef.current = true;
      }
    });
    return () => {
      dragListener?.remove?.();
      zoomListener?.remove?.();
    };
  }, [map]);

  // Helper to fit map bounds smoothly without trapping user controls
  const applyFitBounds = (points: LatLngLiteral[]) => {
    if (!map || typeof google === 'undefined' || !google.maps?.LatLngBounds) return;
    const allPoints = [...points, ...extraBoundsPoints].filter(
      p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng)
    );
    if (allPoints.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    for (const pt of allPoints) {
      bounds.extend(new google.maps.LatLng(pt.lat, pt.lng));
    }
    programmaticFitUntilRef.current = Date.now() + 650;
    map.fitBounds(bounds, { top: 56, right: 48, bottom: 72, left: 48 });
  };

  // Explicit user-triggered recenter
  useEffect(() => {
    if (!map || recenterSignal === lastRecenterSignalRef.current) return;
    lastRecenterSignalRef.current = recenterSignal;
    userInteractedRef.current = false;
    const points = lastFetchedRef.current?.points || [origin, destination];
    applyFitBounds(points);
  }, [recenterSignal, map]);

  useEffect(() => {
    if (!map) return;

    if (
      !Number.isFinite(origin?.lat) ||
      !Number.isFinite(origin?.lng) ||
      !Number.isFinite(destination?.lat) ||
      !Number.isFinite(destination?.lng)
    ) {
      return;
    }

    const effectiveFitKey =
      fitKey || `${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;

    const prev = lastFetchedRef.current;
    if (prev) {
      const destDelta = approxDistanceMeters(prev.destination, destination);
      const origDelta = approxDistanceMeters(prev.origin, origin);
      const elapsed = Date.now() - prev.fetchedAt;
      const sameCategory = prev.vehicleCategory === vehicleCategory;

      // Throttle updates on minor GPS movement to protect Routes API quota and avoid flicker
      if (destDelta < 15 && sameCategory && (origDelta < 35 || elapsed < 6000)) {
        return;
      }
    }

    let isMounted = true;

    fetch('/api/rides/route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originLat: origin.lat,
        originLng: origin.lng,
        destinationLat: destination.lat,
        destinationLng: destination.lng,
        vehicleCategory
      })
    })
      .then(res => res.json())
      .then(data => {
        if (!isMounted || !map) return;

        let points: LatLngLiteral[] = [];
        if (data.success && Array.isArray(data.coordinates) && data.coordinates.length > 0) {
          points = data.coordinates;
          if (onRouteCalculatedRef.current && data.distanceKm != null && data.durationMins != null) {
            onRouteCalculatedRef.current({
              distanceKm: Number(data.distanceKm),
              durationMins: Number(data.durationMins),
              provider: data.provider
            });
          }
        } else {
          points = [origin, destination];
        }

        lastFetchedRef.current = {
          origin: { ...origin },
          destination: { ...destination },
          vehicleCategory,
          fetchedAt: Date.now(),
          points
        };

        if (polylineRef.current) {
          polylineRef.current.setMap(null);
          polylineRef.current = null;
        }

        if (typeof google !== 'undefined' && google.maps && google.maps.Polyline) {
          const polyline = new google.maps.Polyline({
            path: points,
            geodesic: true,
            strokeColor,
            strokeOpacity,
            strokeWeight,
            icons: [
              {
                icon: {
                  path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
                  scale: 2.5,
                  fillColor: strokeColor,
                  fillOpacity: 0.9,
                  strokeWeight: 1,
                  strokeColor: '#FFFFFF'
                },
                offset: '100%'
              }
            ],
            map
          });

          polylineRef.current = polyline;

          // Only auto-fit bounds once per phase key and never override a user who panned/zoomed
          if (fitBounds && !fittedKeysRef.current[effectiveFitKey] && !userInteractedRef.current) {
            fittedKeysRef.current[effectiveFitKey] = true;
            applyFitBounds(points);
          }
        }
      })
      .catch(err => {
        console.warn('Road routing request failed:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [
    map,
    mapsLib,
    origin.lat,
    origin.lng,
    destination.lat,
    destination.lng,
    vehicleCategory,
    strokeColor,
    strokeWeight,
    strokeOpacity,
    fitBounds,
    fitKey
  ]);

  // Clean up polyline on unmount
  useEffect(() => {
    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, []);

  return null;
};
