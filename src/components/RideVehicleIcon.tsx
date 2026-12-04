import React from 'react';
import { CanonicalVehicleCategory, VehicleCategory } from '../types';

export interface VehicleCategoryMeta {
  id: CanonicalVehicleCategory;
  label: string;
  shortLabel: string;
  capacityLabel: string;
  accentHex: string;
}

export const VEHICLE_CATEGORY_META: Record<CanonicalVehicleCategory, VehicleCategoryMeta> = {
  tuktuk: {
    id: 'tuktuk',
    label: 'Tuk-Tuk (Three-Wheeler)',
    shortLabel: 'Tuk-Tuk',
    capacityLabel: 'Up to 3 passengers',
    accentHex: '#F95C4B'
  },
  bike: {
    id: 'bike',
    label: 'Motorbike',
    shortLabel: 'Bike',
    capacityLabel: 'Solo commuter transit',
    accentHex: '#0F766E'
  },
  compact: {
    id: 'compact',
    label: 'Compact Hatchback',
    shortLabel: 'Compact',
    capacityLabel: 'Up to 4 passengers',
    accentHex: '#1D4ED8'
  },
  sedan: {
    id: 'sedan',
    label: 'Comfort Sedan',
    shortLabel: 'Sedan',
    capacityLabel: 'Executive 4-seat saloon',
    accentHex: '#31372B'
  },
  van: {
    id: 'van',
    label: 'Van / XL Group',
    shortLabel: 'Van XL',
    capacityLabel: 'Up to 7 passengers',
    accentHex: '#B45309'
  }
};

/**
 * Normalizes known canonical and alias category strings saved on driver/ride records.
 * Never guesses or infers a vehicle type from unrelated fields.
 */
export function canonicalizeVehicleCategory(raw?: string | VehicleCategory | null): CanonicalVehicleCategory | null {
  if (!raw || typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'tuktuk' || normalized === 'tuk_tuk' || normalized === 'three_wheeler' || normalized === 'auto') {
    return 'tuktuk';
  }
  if (normalized === 'bike' || normalized === 'motorbike' || normalized === 'motorcycle' || normalized === 'scooter') {
    return 'bike';
  }
  if (normalized === 'compact' || normalized === 'mini' || normalized === 'hatchback') {
    return 'compact';
  }
  if (normalized === 'sedan' || normalized === 'saloon' || normalized === 'comfort') {
    return 'sedan';
  }
  if (normalized === 'van' || normalized === 'xl' || normalized === 'minivan' || normalized === 'van_xl') {
    return 'van';
  }
  return null;
}

export function getVehicleCategoryMeta(raw?: string | VehicleCategory | null): VehicleCategoryMeta {
  const canonical = canonicalizeVehicleCategory(raw);
  if (canonical) return VEHICLE_CATEGORY_META[canonical];
  return {
    id: 'compact',
    label: raw ? String(raw) : 'Assigned Vehicle',
    shortLabel: raw ? String(raw) : 'Vehicle',
    capacityLabel: 'Verified transport',
    accentHex: '#31372B'
  };
}

interface RideVehicleIconProps {
  category?: string | VehicleCategory | null;
  className?: string;
  decorative?: boolean;
  title?: string;
}

export const RideVehicleIcon: React.FC<RideVehicleIconProps> = ({
  category,
  className = 'w-5 h-5',
  decorative = true,
  title
}) => {
  const canonical = canonicalizeVehicleCategory(category);
  const meta = getVehicleCategoryMeta(category);
  const ariaLabel = title || meta.label;
  const a11yProps = decorative
    ? { 'aria-hidden': true as const }
    : { role: 'img' as const, 'aria-label': ariaLabel };

  if (canonical === 'tuktuk') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={className} {...a11yProps}>
        {/* Sri Lankan Three-Wheeler Tuk-Tuk */}
        <path
          d="M7 10.5C7 8.567 8.567 7 10.5 7H20.5C22.433 7 24 8.567 24 10.5V19H26.5C27.328 19 28 19.672 28 20.5V22H24.8C24.4 20.3 22.9 19 21 19C19.1 19 17.6 20.3 17.2 22H11.8C11.4 20.3 9.9 19 8 19C6.1 19 4.6 20.3 4.2 22H3.5V17.5C3.5 16.2 4.3 15.1 5.5 14.7L7 14.2V10.5Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10.5 10.5H15V15H8.5V11.8C8.5 11.082 9.082 10.5 9.8 10.5H10.5Z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M18 10.5H21.2C21.64 10.5 22 10.86 22 11.3V15H18V10.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx="8" cy="23" r="2.8" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="21" cy="23" r="2.8" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
      </svg>
    );
  }

  if (canonical === 'bike') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={className} {...a11yProps}>
        {/* Motorbike */}
        <circle cx="7.5" cy="22" r="3.6" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="24.5" cy="22" r="3.6" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.9" />
        <path
          d="M7.5 22L12.5 15H18.5L21 11.5H23.5M12.5 15L15 22H19.5L24.5 22"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10.5 13H15.5C16.3 13 17 13.7 17 14.5V15H11.5L10.5 13Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M21 11.5L22.5 9.5H25" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (canonical === 'sedan') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={className} {...a11yProps}>
        {/* Comfort Sedan (Three-box silhouette) */}
        <path
          d="M3.5 18.5L5.2 14.5H9.2L12.4 10H20.4L23.8 14.5H27.2C28.1 14.5 28.8 15.2 28.8 16.1V19.5C28.8 20.3 28.1 21 27.3 21H25.2C24.8 19.3 23.3 18 21.5 18C19.7 18 18.2 19.3 17.8 21H12.2C11.8 19.3 10.3 18 8.5 18C6.7 18 5.2 19.3 4.8 21H4C3.4 21 3 20.5 3.1 19.9L3.5 18.5Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M11 14.5L13.3 11.5H19.5L21.8 14.5H11Z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <line x1="16.2" y1="11.5" x2="16.2" y2="14.5" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="8.5" cy="21.8" r="2.7" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="21.5" cy="21.8" r="2.7" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
      </svg>
    );
  }

  if (canonical === 'van') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={className} {...a11yProps}>
        {/* Van / XL Group */}
        <path
          d="M3.5 11.5C3.5 9.843 4.843 8.5 6.5 8.5H21.2C22.4 8.5 23.5 9.1 24.1 10.1L26.8 14.3L28 14.8C28.6 15.1 29 15.7 29 16.4V20C29 20.8 28.3 21.5 27.5 21.5H25.3C24.9 19.8 23.4 18.5 21.5 18.5C19.6 18.5 18.1 19.8 17.7 21.5H12.3C11.9 19.8 10.4 18.5 8.5 18.5C6.6 18.5 5.1 19.8 4.7 21.5H4.2C3.8 21.5 3.5 21.2 3.5 20.8V11.5Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M6.2 11H11V14.5H6.2V11ZM13 11H18V14.5H13V11ZM20 11H22.2L24.4 14.5H20V11Z"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <circle cx="8.5" cy="22.2" r="2.7" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
        <circle cx="21.5" cy="22.2" r="2.7" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
      </svg>
    );
  }

  // Compact Hatchback (default for 'compact' or unrecognized canonical string)
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} {...a11yProps}>
      {/* Compact Hatchback */}
      <path
        d="M5 15.5L7.6 10.5C8.1 9.6 9 9 10 9H18.5C19.6 9 20.6 9.6 21.2 10.5L23.5 14H26.5C27.6 14 28.5 14.9 28.5 16V19.8C28.5 20.5 27.9 21 27.2 21H25.2C24.8 19.3 23.3 18 21.5 18C19.7 18 18.2 19.3 17.8 21H12.2C11.8 19.3 10.3 18 8.5 18C6.7 18 5.2 19.3 4.8 21H4.2C3.5 21 3 20.4 3.2 19.7L4.1 16.8C4.3 16.2 4.6 15.8 5 15.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 14.2L10.3 11H19L21 14.2H8.5Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <line x1="14.5" y1="11" x2="14.5" y2="14.2" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="8.5" cy="21.8" r="2.7" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="21.5" cy="21.8" r="2.7" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
};

export default RideVehicleIcon;
