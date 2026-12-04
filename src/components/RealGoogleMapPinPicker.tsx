import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, Map, AdvancedMarker, Pin, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { 
  Check, 
  MapPin, 
  Navigation, 
  Search, 
  AlertCircle, 
  CheckCircle2, 
  RotateCcw, 
  X, 
  Plus, 
  Minus, 
  Maximize2,
  Compass,
  Loader2
} from 'lucide-react';
import { PinConfirmationAnimation } from './PinConfirmationAnimation';

declare const google: any;

export interface GoogleMapPinPickerResult {
  lat: number;
  lng: number;
  latitude: number;
  longitude: number;
  radiusKm?: number;
  formattedAddress?: string;
  placeId?: string;
  city?: string;
  postalCode?: string;
  country?: string;
  province?: string;
  district?: string;
  dsDivision?: string;
  gnDivision?: string;
}

export type PinLocationResult = GoogleMapPinPickerResult;

export interface GoogleMapPinPickerProps {
  initialLat?: number;
  initialLng?: number;
  initialAddress?: string;
  initialRadiusKm?: number;
  radiusKm?: number;
  onRadiusChange?: (r: number) => void;
  showRadiusSlider?: boolean;
  title?: string;
  subtitle?: string;
  description?: string;
  confirmButtonText?: string;
  onConfirm: (result: GoogleMapPinPickerResult) => void;
  onCancel?: () => void;
  initialHasSelection?: boolean;
  targetType?: 'pickup' | 'dropoff';
}

const SRI_LANKA_CENTER = { lat: 7.8731, lng: 80.7718 };

const isValidCoordinate = (lat: number, lng: number) =>
  Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

type Point = { lat: number; lng: number };
type PlaceSuggestion = { description: string; placeId: string; lat?: number; lng?: number };
type AddressComponent = { long_name: string; types: string[] };

/**
 * Web Mercator projection helpers for real OpenStreetMap tile rendering
 */
function projectToMercator(lat: number, lng: number, zoom: number) {
  const scale = 256 * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clampedSin = Math.max(-0.9999, Math.min(0.9999, sinLat));
  const y = (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function unprojectFromMercator(x: number, y: number, zoom: number) {
  const scale = 256 * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

/**
 * Controller to handle Google Maps resizing and centering inside dynamic dialogs
 */
function GoogleMapController({
  point,
  selected,
  panTrigger
}: {
  point: Point;
  selected: boolean;
  panTrigger: number;
}) {
  const map = useMap();
  const lastTrigger = useRef(0);

  // Trigger resize on mount and multiple staggered intervals to prevent clipped tiles
  useEffect(() => {
    if (!map) return;
    const triggers = [50, 150, 350].map(delay =>
      setTimeout(() => {
        try {
          google?.maps?.event?.trigger(map, 'resize');
          if (selected && isValidCoordinate(point.lat, point.lng)) {
            map.setCenter(point);
          }
        } catch (_e) {}
      }, delay)
    );
    return () => triggers.forEach(t => clearTimeout(t));
  }, [map, selected, point.lat, point.lng]);

  // Pan and zoom when point changes or pan is triggered
  useEffect(() => {
    if (!map || !selected) return;

    if (panTrigger > lastTrigger.current) {
      lastTrigger.current = panTrigger;
      try {
        google?.maps?.event?.trigger(map, 'resize');
        map.panTo(point);
        const currentZoom = map.getZoom() ?? 7;
        if (currentZoom < 14) {
          map.setZoom(15);
        }
      } catch (_e) {}
    }
  }, [map, point.lat, point.lng, selected, panTrigger]);

  return null;
}

const addressPart = (components: AddressComponent[] | undefined, type: string) =>
  components?.find(component => component.types.includes(type))?.long_name || '';

const formatResult = (
  point: Point,
  address: string,
  placeId?: string,
  components?: AddressComponent[]
): GoogleMapPinPickerResult => ({
  lat: point.lat,
  lng: point.lng,
  latitude: point.lat,
  longitude: point.lng,
  formattedAddress: address,
  placeId,
  city: addressPart(components, 'locality') || addressPart(components, 'postal_town') || addressPart(components, 'sublocality_level_1') || addressPart(components, 'administrative_area_level_3') || '',
  postalCode: addressPart(components, 'postal_code') || '',
  country: addressPart(components, 'country') || 'Sri Lanka',
  province: addressPart(components, 'administrative_area_level_1') || '',
  district: addressPart(components, 'administrative_area_level_2') || '',
  dsDivision: addressPart(components, 'administrative_area_level_3') || '',
  gnDivision: addressPart(components, 'sublocality_level_1') || ''
});

/**
 * Interactive Real OpenStreetMap Tile Canvas
 * Serves real live tiles when Google Maps JavaScript API key is absent or pending
 */
interface RealTileCanvasProps {
  point: Point;
  selected: boolean;
  targetType: 'pickup' | 'dropoff';
  onSelectPoint: (p: Point) => void;
  panTrigger: number;
}

const RealTileCanvas: React.FC<RealTileCanvasProps> = ({
  point,
  selected,
  targetType,
  onSelectPoint,
  panTrigger
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [center, setCenter] = useState<Point>(
    isValidCoordinate(point.lat, point.lng) ? point : SRI_LANKA_CENTER
  );
  const [zoom, setZoom] = useState<number>(selected ? 14 : 9);
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 600, height: 360 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ clientX: number; clientY: number; center: Point } | null>(null);
  const totalDragDistanceRef = useRef(0);

  // ResizeObserver to track container dimensions accurately
  useEffect(() => {
    if (!containerRef.current) return;
    const updateSize = () => {
      if (containerRef.current) {
        const { clientWidth, clientHeight } = containerRef.current;
        if (clientWidth > 0 && clientHeight > 0) {
          setSize({ width: clientWidth, height: clientHeight });
        }
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Update center when panTrigger changes or selected point changes externally
  useEffect(() => {
    if (selected && isValidCoordinate(point.lat, point.lng)) {
      setCenter(point);
      if (zoom < 13) setZoom(14);
    }
  }, [panTrigger, point.lat, point.lng, selected]);

  // Calculate visible tiles for current center & zoom
  const centerMerc = useMemo(() => projectToMercator(center.lat, center.lng, zoom), [center.lat, center.lng, zoom]);
  const markerMerc = useMemo(() => projectToMercator(point.lat, point.lng, zoom), [point.lat, point.lng, zoom]);

  const markerScreenPos = useMemo(() => {
    return {
      x: markerMerc.x - centerMerc.x + size.width / 2,
      y: markerMerc.y - centerMerc.y + size.height / 2
    };
  }, [markerMerc, centerMerc, size]);

  const tiles = useMemo(() => {
    const tileList: Array<{ key: string; url: string; left: number; top: number }> = [];
    const numTiles = Math.pow(2, zoom);
    const startTileX = Math.floor((centerMerc.x - size.width / 2) / 256);
    const endTileX = Math.floor((centerMerc.x + size.width / 2) / 256);
    const startTileY = Math.floor((centerMerc.y - size.height / 2) / 256);
    const endTileY = Math.floor((centerMerc.y + size.height / 2) / 256);

    for (let tx = startTileX; tx <= endTileX; tx++) {
      for (let ty = startTileY; ty <= endTileY; ty++) {
        const wrappedX = ((tx % numTiles) + numTiles) % numTiles;
        if (ty >= 0 && ty < numTiles) {
          const left = tx * 256 - centerMerc.x + size.width / 2;
          const top = ty * 256 - centerMerc.y + size.height / 2;
          tileList.push({
            key: `${zoom}-${tx}-${ty}`,
            url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
            left,
            top
          });
        }
      }
    }
    return tileList;
  }, [centerMerc, size, zoom]);

  // Pointer / touch handlers for panning and tapping
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      center: { ...center }
    };
    totalDragDistanceRef.current = 0;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;
    totalDragDistanceRef.current += Math.hypot(e.movementX, e.movementY);

    const startMerc = projectToMercator(dragStartRef.current.center.lat, dragStartRef.current.center.lng, zoom);
    const newMerc = { x: startMerc.x - dx, y: startMerc.y - dy };
    const newCoord = unprojectFromMercator(newMerc.x, newMerc.y, zoom);
    setCenter(newCoord);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);

    // If pointer barely moved (tap/click), place/move the pin to that exact coordinate
    if (totalDragDistanceRef.current < 6 && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;
      const clickMerc = {
        x: centerMerc.x - size.width / 2 + clickX,
        y: centerMerc.y - size.height / 2 + clickY
      };
      const clickedCoord = unprojectFromMercator(clickMerc.x, clickMerc.y, zoom);
      if (isValidCoordinate(clickedCoord.lat, clickedCoord.lng)) {
        onSelectPoint(clickedCoord);
      }
    }
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.deltaY < 0 && zoom < 18) {
      setZoom(z => Math.min(18, z + 1));
    } else if (e.deltaY > 0 && zoom > 6) {
      setZoom(z => Math.max(6, z - 1));
    }
  };

  const isPickup = targetType === 'pickup';

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setIsDragging(false)}
      onWheel={handleWheel}
      className="relative w-full h-full overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing bg-[#E8DEC8]/35"
      style={{ touchAction: 'none' }}
      aria-label="Interactive map. Click or tap to place pin, drag to pan, scroll to zoom."
    >
      {/* Real OpenStreetMap Raster Tiles */}
      <div className="absolute inset-0 pointer-events-none">
        {tiles.map(tile => (
          <img
            key={tile.key}
            src={tile.url}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute w-[256px] h-[256px] max-w-none pointer-events-none select-none transition-opacity duration-150"
            style={{
              transform: `translate3d(${Math.round(tile.left)}px, ${Math.round(tile.top)}px, 0)`
            }}
          />
        ))}
      </div>

      {/* Pin Marker on Screen */}
      {selected && isValidCoordinate(point.lat, point.lng) && (
        <div
          className="absolute z-20 pointer-events-none -translate-x-1/2 -translate-y-full transition-transform duration-75"
          style={{
            transform: `translate3d(${Math.round(markerScreenPos.x)}px, ${Math.round(markerScreenPos.y)}px, 0)`
          }}
        >
          <div className="relative flex flex-col items-center">
            {/* Pulsing Target Ring */}
            <div
              className={`absolute bottom-0 w-6 h-3 rounded-full opacity-40 blur-xs ${
                isPickup ? 'bg-emerald-600' : 'bg-red-600'
              }`}
            />
            {/* Custom High-Visibility Pin */}
            <div
              className={`flex items-center justify-center p-2 rounded-[10px] shadow-[0_0_0_2.5px_rgba(255,255,255,0.92),0_10px_22px_rgba(0,0,0,0.28)] ${
                isPickup ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
              }`}
            >
              {isPickup ? (
                <MapPin className="w-5 h-5 fill-white stroke-emerald-600" />
              ) : (
                <Navigation className="w-5 h-5 fill-white stroke-red-600" />
              )}
            </div>
            {/* Pin pointer tip */}
            <svg className="w-3 h-2 -mt-0.5 drop-shadow-sm" viewBox="0 0 12 8" aria-hidden="true">
              <path d="M6 8L0 0h12L6 8z" fill={isPickup ? '#059669' : '#dc2626'} />
            </svg>
          </div>
        </div>
      )}

      {/* Floating Map Zoom & Centering Controls */}
      <div className="absolute right-3 top-3 z-30 flex flex-col gap-1.5 shadow-md">
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            setZoom(z => Math.min(18, z + 1));
          }}
          disabled={zoom >= 18}
          title="Zoom in"
          aria-label="Zoom in"
          className="w-8 h-8 flex items-center justify-center findora-glass hover:bg-[#FAF7EE] text-[#31372B] rounded-xl text-sm font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-40"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            setZoom(z => Math.max(6, z - 1));
          }}
          disabled={zoom <= 6}
          title="Zoom out"
          aria-label="Zoom out"
          className="w-8 h-8 flex items-center justify-center findora-glass hover:bg-[#FAF7EE] text-[#31372B] rounded-xl text-sm font-bold shadow-xs cursor-pointer transition-colors disabled:opacity-40"
        >
          <Minus className="w-4 h-4" />
        </button>
        {selected && (
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              setCenter(point);
            }}
            title="Center on selected pin"
            aria-label="Center on selected pin"
            className="w-8 h-8 flex items-center justify-center findora-glass hover:bg-[#FAF7EE] text-[#C93B2B] rounded-xl shadow-xs cursor-pointer transition-colors"
          >
            <Compass className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Crosshair Guidance Indicator */}
      <div className="absolute left-3 bottom-3 z-20 findora-glass px-2.5 py-1 rounded-xl text-[11px] text-[#5C6355] pointer-events-none shadow-xs">
        <span>Tap anywhere to place pin · Drag to pan</span>
      </div>
    </div>
  );
};

/**
 * Main Map Picker Body Component
 */
const MapPickerBody: React.FC<GoogleMapPinPickerProps> = ({
  initialLat,
  initialLng,
  initialAddress = '',
  initialRadiusKm,
  radiusKm: radiusProp,
  onRadiusChange,
  showRadiusSlider = false,
  title,
  subtitle,
  description,
  confirmButtonText = 'Confirm Location',
  onConfirm,
  onCancel,
  initialHasSelection = false,
  targetType = 'pickup'
}) => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '') as string;
  const mapsMapId = ((import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || '') as string).trim() || 'DEMO_MAP_ID';
  const places = useMapsLibrary('places');
  const geocoding = useMapsLibrary('geocoding');

  const hasInitialPoint = initialLat != null && initialLng != null && isValidCoordinate(initialLat, initialLng);
  const [point, setPoint] = useState<Point>(
    hasInitialPoint ? { lat: initialLat!, lng: initialLng! } : SRI_LANKA_CENTER
  );
  const [selected, setSelected] = useState<boolean>(Boolean(initialHasSelection && hasInitialPoint));
  const [address, setAddress] = useState<string>(initialAddress);
  const [isGeocoding, setIsGeocoding] = useState<boolean>(false);
  const [placeId, setPlaceId] = useState<string | undefined>();
  const [addressComponents, setAddressComponents] = useState<AddressComponent[]>([]);
  const [search, setSearch] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [locationSuccessNotice, setLocationSuccessNotice] = useState<string | null>(null);
  const [radius, setRadius] = useState(initialRadiusKm ?? radiusProp ?? 3);
  const [isLocating, setIsLocating] = useState(false);
  const [panTrigger, setPanTrigger] = useState(0);

  const geocodeSequence = useRef(0);
  const center = useMemo(() => point, [point.lat, point.lng]);

  // Synchronize when initial props change
  useEffect(() => {
    if (!hasInitialPoint) return;
    setPoint({ lat: initialLat!, lng: initialLng! });
    setSelected(Boolean(initialHasSelection));
    if (initialAddress) {
      setAddress(initialAddress);
    }
  }, [initialLat, initialLng, initialAddress, initialHasSelection, hasInitialPoint]);

  // Real-time suggestions: Google Places if available, otherwise Nominatim Sri Lanka
  useEffect(() => {
    const input = search.trim();
    if (input.length < 2) {
      setSuggestions([]);
      return;
    }

    let active = true;
    setIsSearching(true);
    const timer = window.setTimeout(async () => {
      // 1. If Google Places is loaded
      if (places) {
        try {
          const service = new places.AutocompleteService();
          const { predictions } = await service.getPlacePredictions({
            input,
            componentRestrictions: { country: 'lk' }
          });
          if (active) {
            setSuggestions(
              (predictions || []).slice(0, 6).map(item => ({
                description: item.description,
                placeId: item.place_id
              }))
            );
            setIsSearching(false);
          }
        } catch (_err) {
          if (active) {
            setSuggestions([]);
            setIsSearching(false);
          }
        }
        return;
      }

      // 2. Fallback Nominatim Sri Lanka search for real coordinates
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&countrycodes=lk&limit=6&q=${encodeURIComponent(input)}`,
          { headers: { 'Accept': 'application/json' } }
        );
        const items = await res.json();
        if (active && Array.isArray(items)) {
          setSuggestions(
            items.map((item: any) => ({
              description: item.display_name,
              placeId: String(item.place_id || item.osm_id),
              lat: parseFloat(item.lat),
              lng: parseFloat(item.lon)
            }))
          );
        }
      } catch (_err) {
        if (active) setSuggestions([]);
      } finally {
        if (active) setIsSearching(false);
      }
    }, 280);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [places, search]);

  // Reverse geocode selected point
  useEffect(() => {
    if (!selected || !isValidCoordinate(point.lat, point.lng)) return;
    const sequence = ++geocodeSequence.current;
    let active = true;
    setIsGeocoding(true);

    // If Google Geocoding library is present
    if (geocoding) {
      new geocoding.Geocoder()
        .geocode({ location: point })
        .then(({ results }) => {
          if (!active || sequence !== geocodeSequence.current) return;
          const result = results?.[0];
          if (result) {
            setAddress(result.formatted_address);
            if (result.place_id) setPlaceId(result.place_id);
            setAddressComponents(result.address_components || []);
          }
          setIsGeocoding(false);
        })
        .catch(() => {
          if (active && sequence === geocodeSequence.current) {
            setIsGeocoding(false);
          }
        });
      return () => { active = false; };
    }

    // Fallback Nominatim reverse geocoding
    fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${point.lat}&lon=${point.lng}`)
      .then(res => res.json())
      .then(data => {
        if (!active || sequence !== geocodeSequence.current) return;
        if (data && data.display_name) {
          setAddress(data.display_name);
        }
        setIsGeocoding(false);
      })
      .catch(() => {
        if (active && sequence === geocodeSequence.current) {
          setIsGeocoding(false);
        }
      });

    return () => { active = false; };
  }, [geocoding, point.lat, point.lng, selected]);

  const choosePoint = useCallback(
    (next: Point, label?: string, id?: string, forceCenter = false) => {
      if (!isValidCoordinate(next.lat, next.lng)) {
        setError('Please select a valid coordinate on the map.');
        return;
      }

      setPoint(next);
      setSelected(true);
      setError(null);
      setSuggestions([]);
      setAddressComponents([]);

      if (label) {
        setAddress(label);
      } else {
        setAddress(`Coordinates (${next.lat.toFixed(5)}, ${next.lng.toFixed(5)})`);
      }

      if (id) {
        setPlaceId(id);
      } else {
        setPlaceId(undefined);
      }

      if (forceCenter) {
        setPanTrigger(Date.now());
      }
    },
    []
  );

  const chooseSuggestion = (suggestion: PlaceSuggestion) => {
    setSearch(suggestion.description);
    setSuggestions([]);
    setError(null);
    setLocationSuccessNotice(null);

    // If suggestion already contains lat/lng from Nominatim
    if (suggestion.lat != null && suggestion.lng != null) {
      choosePoint({ lat: suggestion.lat, lng: suggestion.lng }, suggestion.description, suggestion.placeId, true);
      setLocationSuccessNotice('✓ Address selected and pinned on map.');
      return;
    }

    // Google Geocoder
    if (geocoding && suggestion.placeId) {
      new geocoding.Geocoder()
        .geocode({ placeId: suggestion.placeId })
        .then(({ results }) => {
          const result = results?.[0];
          const location = result?.geometry?.location;
          if (!result || !location) {
            setError('Could not locate that address. Please select another suggestion or click the map.');
            return;
          }
          choosePoint(
            { lat: location.lat(), lng: location.lng() },
            result.formatted_address,
            result.place_id,
            true
          );
          setAddressComponents(result.address_components || []);
          setLocationSuccessNotice('✓ Address selected and pinned on map.');
        })
        .catch(() => {
          setError('Address lookup failed. Please tap directly on the map or retry.');
        });
    }
  };

  const searchFirstSuggestion = () => {
    if (suggestions[0]) {
      chooseSuggestion(suggestions[0]);
    } else if (search.trim()) {
      setError(`No verified match found for "${search.trim()}". Try selecting directly on the map or entering a known landmark.`);
    }
  };

  // Request browser location
  const useMyLocation = () => {
    setError(null);
    setLocationSuccessNotice(null);

    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setError('Device location requires a secure HTTPS connection. Please search or pick your pin on the map.');
      return;
    }

    if (!navigator.geolocation) {
      setError('Location access is not available on this browser. Please enter an address or choose a point on the map.');
      return;
    }

    setIsLocating(true);

    navigator.geolocation.getCurrentPosition(
      position => {
        setIsLocating(false);
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));

        if (!isValidCoordinate(lat, lng)) {
          setError('Invalid location coordinates returned by device.');
          return;
        }

        choosePoint({ lat, lng }, undefined, undefined, true);
        setLocationSuccessNotice('✓ Current location detected and pinned on map.');
      },
      err => {
        setIsLocating(false);
        let errorMsg = 'Could not get your location. Allow location access or choose a point on the map.';
        if (err.code === err.PERMISSION_DENIED) {
          errorMsg = 'Location permission was denied. Please allow location access in your browser or select your pin on the map.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          errorMsg = 'Location services are unavailable on your device. Please choose a point directly on the map.';
        } else if (err.code === err.TIMEOUT) {
          errorMsg = 'Location request timed out. Please check your signal and click "My location" to retry.';
        }
        setError(errorMsg);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const [confirmationState, setConfirmationState] = useState<{
    isActive: boolean;
    result: GoogleMapPinPickerResult;
  } | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  const confirm = async () => {
    if (!selected || !isValidCoordinate(point.lat, point.lng)) {
      setError('Choose a valid location first by searching, tapping "My Location", or clicking the map.');
      return;
    }
    if (isConfirming || confirmationState?.isActive) return;

    setIsConfirming(true);
    let confirmedAddress = address || `Coordinates (${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`;
    let confirmedPlaceId = placeId;
    let confirmedComponents = addressComponents;

    const finalResult = {
      ...formatResult(point, confirmedAddress, confirmedPlaceId, confirmedComponents),
      radiusKm: radius
    };

    setConfirmationState({
      isActive: true,
      result: finalResult
    });
  };

  const handleAnimationComplete = () => {
    if (confirmationState?.result) {
      onConfirm(confirmationState.result);
    }
  };

  const isPickup = targetType === 'pickup';

  return (
    <div className="flex flex-col h-full space-y-3 relative">
      {/* Confirmation Animation Overlay */}
      {confirmationState?.isActive && (
        <PinConfirmationAnimation
          address={confirmationState.result.formattedAddress || address}
          lat={point.lat}
          lng={point.lng}
          isStorePin={false}
          onAnimationComplete={handleAnimationComplete}
        />
      )}

      {/* Optional In-Card Header (if title or subtitle provided) */}
      {(title || subtitle || description) && (
        <div className="space-y-0.5 pb-0.5">
          {title && <h3 className="font-editorial text-base font-semibold text-[#31372B]">{title}</h3>}
          {subtitle && <p className="text-xs text-[#5C6355]">{subtitle}</p>}
          {description && <p className="text-[11px] text-[#5C6355]">{description}</p>}
        </div>
      )}

      {/* Search Bar & My Location Controls */}
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        {/* Search Input with Autocomplete */}
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3 top-2.5 z-10 h-4 w-4 text-[#5C6355]" />
          <input
            type="search"
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setError(null);
              setLocationSuccessNotice(null);
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                searchFirstSuggestion();
              }
              if (e.key === 'Escape') setSuggestions([]);
            }}
            placeholder="Search landmark, street, or town in Sri Lanka..."
            autoComplete="off"
            aria-label="Search location"
            aria-expanded={suggestions.length > 0}
            className="glass-input w-full pl-9 pr-8 py-2 text-xs rounded-xl"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSuggestions([]);
              }}
              className="absolute right-2.5 top-2.5 text-[#5C6355] hover:text-[#31372B] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Autocomplete Suggestions Dropdown */}
          {suggestions.length > 0 && (
            <ul
              role="listbox"
              className="findora-glass-elevated absolute left-0 right-0 top-full z-40 mt-1.5 max-h-56 overflow-y-auto rounded-2xl p-1.5 space-y-1"
            >
              {suggestions.map((item, idx) => (
                <li key={`${item.placeId}-${idx}`}>
                  <button
                    type="button"
                    role="option"
                    onClick={() => chooseSuggestion(item)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-left text-xs text-[#31372B] hover:bg-[#E8DEC8]/45 flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#C93B2B] shrink-0" />
                    <span className="truncate">{item.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Action Buttons: Search & My Location */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={searchFirstSuggestion}
            disabled={isSearching}
            className="glass-btn-secondary flex-1 sm:flex-initial px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isSearching ? 'Searching...' : 'Search'}
          </button>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={isLocating}
            title="Detect and center your current device location"
            className="glass-btn-secondary flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isLocating ? (
              <RotateCcw className="h-3.5 w-3.5 animate-spin text-[#C93B2B]" />
            ) : (
              <Navigation className="h-3.5 w-3.5 text-[#C93B2B]" />
            )}
            <span>{isLocating ? 'Locating...' : 'My Location'}</span>
          </button>
        </div>
      </div>

      {/* Status Notifications */}
      {locationSuccessNotice && (
        <div className="flex items-center gap-2 p-2.5 bg-emerald-50/85 backdrop-blur-xl text-emerald-900 rounded-xl text-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
          <span>{locationSuccessNotice}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2 p-2.5 bg-red-50/85 backdrop-blur-xl text-red-900 rounded-xl text-xs">
          <AlertCircle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
          <div className="space-y-1 flex-1">
            <p className="font-medium leading-snug">{error}</p>
            <div className="flex gap-3 text-[11px] font-semibold">
              <button
                type="button"
                onClick={useMyLocation}
                className="underline hover:text-red-950 cursor-pointer"
              >
                Retry Location
              </button>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-red-700 hover:text-red-900 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Map Viewport Container: Flexible and Responsive */}
      <div className="relative w-full h-[260px] xs:h-[300px] sm:h-[360px] md:h-[400px] min-h-[220px] max-h-[50vh] rounded-2xl overflow-hidden bg-[#E8DEC8]/30 shadow-[0_12px_32px_-12px_rgba(49,55,43,0.16)]">
        {apiKey ? (
          <Map
            defaultCenter={center}
            defaultZoom={selected ? 15 : hasInitialPoint ? 13 : 8}
            mapId={mapsMapId}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            gestureHandling="greedy"
            onClick={event => {
              const location = event.detail.latLng;
              if (location) {
                choosePoint(location, undefined, undefined, false);
                setLocationSuccessNotice('✓ Pin placed at clicked location.');
              }
            }}
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl
          >
            <GoogleMapController point={point} selected={selected} panTrigger={panTrigger} />
            {selected && isValidCoordinate(point.lat, point.lng) && (
              <AdvancedMarker
                position={point}
                draggable
                onDragEnd={event => {
                  const location = event.latLng;
                  if (location) {
                    choosePoint({ lat: location.lat(), lng: location.lng() }, undefined, undefined, false);
                    setLocationSuccessNotice('✓ Pin updated to new position.');
                  }
                }}
              >
                <Pin
                  background={targetType === 'pickup' ? '#059669' : '#DC2626'}
                  borderColor={targetType === 'pickup' ? '#047857' : '#B91C1C'}
                  glyphColor="#ffffff"
                />
              </AdvancedMarker>
            )}
          </Map>
        ) : (
          /* Real Interactive OpenStreetMap Tile Canvas when Google Maps API Key is absent */
          <RealTileCanvas
            point={point}
            selected={selected}
            targetType={targetType}
            onSelectPoint={p => {
              choosePoint(p, undefined, undefined, false);
              setLocationSuccessNotice('✓ Pin placed at selected location.');
            }}
            panTrigger={panTrigger}
          />
        )}
      </div>

      {/* Selected Location Summary Footer */}
      <div className="glass-surface flex items-center justify-between gap-3 text-xs p-3.5 rounded-2xl">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            className={`p-2 rounded-xl shrink-0 ${
              isPickup ? 'bg-emerald-600/12 text-emerald-800' : 'bg-[#F95C4B]/15 text-[#C93B2B]'
            }`}
          >
            {isPickup ? <MapPin className="h-4 w-4" /> : <Navigation className="h-4 w-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-semibold ${isPickup ? 'text-emerald-800' : 'text-[#C93B2B]'}`}>
                {isPickup ? 'Pickup Location' : 'Destination'}
              </span>
              {isGeocoding && (
                <span className="flex items-center gap-1 text-[11px] text-[#5C6355]">
                  <Loader2 className="w-3 h-3 animate-spin text-[#C93B2B]" />
                  <span>Resolving address...</span>
                </span>
              )}
            </div>
            <p className="truncate font-semibold text-[#31372B] text-xs">
              {selected
                ? address || `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`
                : 'No location selected — tap on the map, use "My Location", or search'}
            </p>
          </div>
        </div>

        {selected && isValidCoordinate(point.lat, point.lng) ? (
          <div className="shrink-0 text-right">
            <span className="font-mono text-[11px] font-bold text-[#31372B] tabular-nums block">
              {point.lat.toFixed(4)}, {point.lng.toFixed(4)}
            </span>
            <span className="text-[11px] text-emerald-700 font-semibold">✓ Pinned</span>
          </div>
        ) : (
          <span className="shrink-0 text-[11px] font-semibold text-amber-800">
            Selection Required
          </span>
        )}
      </div>

      {showRadiusSlider && (
        <div className="glass-surface space-y-1.5 p-3.5 text-xs rounded-2xl">
          <div className="flex justify-between font-semibold text-[#31372B] tabular-nums">
            <span>Delivery coverage radius</span>
            <span>{radius.toFixed(1)} km</span>
          </div>
          <input
            type="range"
            min="0.5"
            max="15"
            step="0.5"
            value={radius}
            onChange={event => {
              const next = Number(event.target.value);
              setRadius(next);
              onRadiusChange?.(next);
            }}
            className="w-full accent-[#F95C4B]"
          />
        </div>
      )}

      {/* Confirmation and Cancel Buttons Footer */}
      <div className="flex items-center justify-between gap-2 pt-3 mt-auto">
        <div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="glass-btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={!selected || isConfirming || isLocating || Boolean(confirmationState?.isActive) || !isValidCoordinate(point.lat, point.lng)}
          onClick={confirm}
          className="findora-btn-coral flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {isConfirming && !confirmationState?.isActive ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Check className="h-3.5 w-3.5" />
          )}
          <span>{isConfirming && !confirmationState?.isActive ? 'Saving…' : confirmButtonText}</span>
        </button>
      </div>
    </div>
  );
};

export const GoogleMapPinPicker: React.FC<GoogleMapPinPickerProps> = props => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '') as string;
  if (!apiKey) {
    // If no Google Maps API Key is configured in environment, render MapPickerBody directly
    // which operates seamlessly with real OpenStreetMap tiles
    return <MapPickerBody {...props} />;
  }
  return (
    <APIProvider apiKey={apiKey} libraries={['places', 'geocoding', 'marker']}>
      <MapPickerBody {...props} />
    </APIProvider>
  );
};

export const RealGoogleMapPinPicker = GoogleMapPinPicker;
export default GoogleMapPinPicker;
