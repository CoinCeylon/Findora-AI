import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  AdvancedMarkerAnchorPoint,
  CollisionBehavior
} from '@vis.gl/react-google-maps';
import { RideVehicleIcon, getVehicleCategoryMeta } from './RideVehicleIcon';
import { DriverLocationStatus, VehicleCategory } from '../types';

export interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface AnimatedDriverMarkerProps {
  position: LatLngLiteral;
  bearing?: number;
  driverName?: string;
  driverCode?: string;
  vehicleCategory?: VehicleCategory | string | null;
  vehiclePlate?: string;
  locationStatus?: DriverLocationStatus;
  isStale?: boolean;
  isSelected?: boolean;
  onSelect?: () => void;
  title?: string;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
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

function interpolateShortestAngle(fromDeg: number, toDeg: number, progress: number): number {
  const diff = ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
  return (fromDeg + diff * progress + 360) % 360;
}

function formatCompactTag(driverName?: string, driverCode?: string, vehiclePlate?: string): string {
  const firstToken = (driverName || '').trim().split(/\s+/)[0];
  const shortName = firstToken ? firstToken.slice(0, 12) : 'Driver';
  if (driverCode) {
    return `${shortName} · ${driverCode}`;
  }
  if (vehiclePlate) {
    return `${shortName} · ${vehiclePlate}`;
  }
  return shortName;
}

export const AnimatedDriverMarker: React.FC<AnimatedDriverMarkerProps> = ({
  position,
  bearing,
  driverName,
  driverCode,
  vehicleCategory,
  vehiclePlate,
  locationStatus = 'sharing',
  isStale = false,
  isSelected = false,
  onSelect,
  title
}) => {
  const [displayPos, setDisplayPos] = useState<LatLngLiteral>(position);
  const [displayBearing, setDisplayBearing] = useState<number | undefined>(bearing);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const currentPosRef = useRef<LatLngLiteral>(position);
  const currentBearingRef = useRef<number | undefined>(bearing);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setPrefersReducedMotion(mq.matches);
    onChange();
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  useEffect(() => {
    if (!Number.isFinite(position?.lat) || !Number.isFinite(position?.lng)) return;

    const fromPos = currentPosRef.current;
    const fromBearing = currentBearingRef.current;
    const distanceMeters = approxDistanceMeters(fromPos, position);

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    // Snap immediately on tiny jitter (<1m), huge jumps (>3km), or prefers-reduced-motion
    if (prefersReducedMotion || distanceMeters < 1 || distanceMeters > 3000) {
      currentPosRef.current = position;
      currentBearingRef.current = bearing;
      setDisplayPos(position);
      setDisplayBearing(bearing);
      return;
    }

    const durationMs = 900;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const rawProgress = Math.min(1, elapsed / durationMs);
      const t = easeOutCubic(rawProgress);

      const nextLat = fromPos.lat + (position.lat - fromPos.lat) * t;
      const nextLng = fromPos.lng + (position.lng - fromPos.lng) * t;
      const nextPos = { lat: nextLat, lng: nextLng };

      currentPosRef.current = nextPos;
      setDisplayPos(nextPos);

      if (bearing != null && Number.isFinite(bearing)) {
        const nextBrg =
          fromBearing != null && Number.isFinite(fromBearing)
            ? interpolateShortestAngle(fromBearing, bearing, t)
            : bearing;
        currentBearingRef.current = nextBrg;
        setDisplayBearing(nextBrg);
      }

      if (rawProgress < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        currentPosRef.current = position;
        currentBearingRef.current = bearing;
        setDisplayPos(position);
        setDisplayBearing(bearing);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [position.lat, position.lng, bearing, prefersReducedMotion]);

  const vehicleMeta = getVehicleCategoryMeta(vehicleCategory);
  const compactTag = formatCompactTag(driverName, driverCode, vehiclePlate);

  const statusTone =
    locationStatus === 'permission_denied' || locationStatus === 'unavailable'
      ? 'bg-red-500'
      : isStale
      ? 'bg-amber-400'
      : 'bg-emerald-400';

  const accessibleLabel =
    title ||
    `${driverName || 'Assigned Driver'}${driverCode ? ` (${driverCode})` : ''}, ${vehicleMeta.label}${
      vehiclePlate ? `, plate ${vehiclePlate}` : ''
    }. Tap for live vehicle and arrival details.`;

  return (
    <AdvancedMarker
      position={displayPos}
      anchorPoint={AdvancedMarkerAnchorPoint.CENTER}
      collisionBehavior={CollisionBehavior.REQUIRED}
      zIndex={1000}
      clickable={Boolean(onSelect)}
      onClick={onSelect}
      title={accessibleLabel}
    >
      <div className="flex flex-col items-center select-none pointer-events-auto">
        {/* Compact Driver ID / Name Tag above vehicle marker */}
        <div
          className={`mb-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold tracking-tight whitespace-nowrap flex items-center gap-1.5 backdrop-blur-md ${
            isSelected
              ? 'bg-[#F95C4B]/95 text-[#FAF7EE] shadow-[0_6px_18px_-4px_rgba(249,92,75,0.55),0_0_0_1.5px_rgba(250,247,238,0.92)]'
              : 'bg-[#31372B]/90 text-[#FAF7EE] shadow-[0_6px_16px_-4px_rgba(49,55,43,0.45),0_0_0_1.5px_rgba(250,247,238,0.85)]'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusTone} ${
              !prefersReducedMotion && locationStatus === 'sharing' && !isStale ? 'animate-pulse' : ''
            }`}
          />
          <span className="font-mono tabular-nums">{compactTag}</span>
        </div>

        {/* Accessible 44x44+ touch-target marker button with upright vehicle icon & optional heading chevron */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.();
          }}
          aria-label={accessibleLabel}
          aria-expanded={isSelected}
          className={`relative min-w-[44px] min-h-[44px] px-2.5 py-1.5 rounded-xl flex items-center justify-center cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] ${
            isSelected
              ? 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_12px_28px_-6px_rgba(249,92,75,0.6),0_0_0_2px_rgba(250,247,238,0.95),0_0_0_6px_rgba(249,92,75,0.28)]'
              : 'bg-[#31372B]/95 hover:bg-[#22261E] text-[#E8DEC8] shadow-[0_10px_24px_-6px_rgba(49,55,43,0.5),0_0_0_2px_rgba(250,247,238,0.9),0_0_0_5px_rgba(49,55,43,0.18)]'
          }`}
        >
          {/* Optional heading cone behind/around vehicle marker */}
          {displayBearing != null && Number.isFinite(displayBearing) && (
            <span
              aria-hidden="true"
              className="absolute -top-2.5 left-1/2 -translate-x-1/2 pointer-events-none"
              style={{
                transform: `rotate(${Math.round(displayBearing)}deg)`,
                transformOrigin: '50% 24px'
              }}
            >
              <svg width="10" height="7" viewBox="0 0 10 7" className="block drop-shadow-sm">
                <polygon points="5,0 10,7 0,7" fill="#F95C4B" />
              </svg>
            </span>
          )}
          <RideVehicleIcon category={vehicleCategory} className="w-6 h-6 shrink-0" />
        </button>
      </div>
    </AdvancedMarker>
  );
};

export default AnimatedDriverMarker;
