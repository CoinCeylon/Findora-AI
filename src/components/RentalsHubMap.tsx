import React, { useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, Map as GoogleMap, AdvancedMarker, useMap } from '@vis.gl/react-google-maps';
import { Crosshair, Minus, Plus, Navigation2, Compass, Layers, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RadialOrbitMenu } from './RadialOrbitMenu';
import { convertCurrency } from '../utils/currencyService';
import {
  calculatePolygonAreaMetrics,
  type LatLngPoint,
  type RentalListing,
} from '../services/rentalService';

declare const google: any;

const SRI_LANKA_DEFAULT_CENTER = { lat: 7.2906, lng: 80.1800 };
const TILE_SIZE = 256;

const latLngToWorld = (lat: number, lng: number, zoom: number) => {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clampedSin = Math.max(-0.9999, Math.min(0.9999, sinLat));
  const y = (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI)) * scale;
  return { x, y };
};

const worldToLatLng = (x: number, y: number, zoom: number) => {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
};

const metersToPixelsAtLat = (meters: number, lat: number, zoom: number) => {
  const metersPerPixel = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
  if (!Number.isFinite(metersPerPixel) || metersPerPixel <= 0) return 24;
  return Math.max(12, Math.min(340, meters / metersPerPixel));
};

function formatCompactPinPrice(
  priceLkr: number,
  billingUnit: string,
  displayCurrency: string,
  exchangeData: any
): string {
  const converted = convertCurrency(priceLkr, 'LKR', displayCurrency, exchangeData);
  const val = converted.convertedAmount;
  const unitShort =
    billingUnit === 'hour' ? 'hr' : billingUnit === 'day' ? 'd' : billingUnit === 'month' ? 'mo' : 'yr';
  const symbol = displayCurrency === 'LKR' ? 'Rs.' : `${displayCurrency} `;
  let numStr = '';
  if (val >= 1000000) {
    numStr = `${(val / 1000000).toFixed(val % 1000000 === 0 ? 0 : 1)}M`;
  } else if (val >= 1000) {
    numStr = `${(val / 1000).toFixed(val >= 10000 || val % 1000 === 0 ? 0 : 1)}k`;
  } else {
    numStr = `${Math.round(val)}`;
  }
  return `${symbol}${numStr}/${unitShort}`;
}

export interface CommuteTargetState {
  label: string;
  lat: number;
  lng: number;
  radiusKm: number;
}

export interface RentalsHubMapProps {
  listings: RentalListing[];
  selectedListingId: string | null;
  hoveredListingId?: string | null;
  onSelectListing: (listing: RentalListing) => void;
  commuteMode?: boolean;
  commuteTarget?: CommuteTargetState | null;
  onSetCommutePin?: (pt: LatLngPoint) => void;
  polygonDrawMode?: boolean;
  draftPolygon?: LatLngPoint[];
  onAddPolygonPoint?: (pt: LatLngPoint) => void;
  focusCenter?: LatLngPoint | null;
  heightClassName?: string;
}

const GoogleRentalOverlays: React.FC<{
  selectedListing: RentalListing | null;
  commuteTarget?: CommuteTargetState | null;
  polygonDrawMode?: boolean;
  draftPolygon?: LatLngPoint[];
  focusCenter?: LatLngPoint | null;
}> = ({ selectedListing, commuteTarget, polygonDrawMode, draftPolygon, focusCenter }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (focusCenter) {
      map.panTo(focusCenter);
    } else if (selectedListing) {
      map.panTo({ lat: selectedListing.latitude, lng: selectedListing.longitude });
      const currentZoom = map.getZoom();
      if (typeof currentZoom === 'number' && currentZoom < 12) {
        map.setZoom(selectedListing.rentalCategory === 'land' && selectedListing.landBoundaryPolygon.length >= 3 ? 16 : 13);
      }
    } else if (commuteTarget) {
      map.panTo({ lat: commuteTarget.lat, lng: commuteTarget.lng });
    }
  }, [map, selectedListing, commuteTarget, focusCenter]);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google?.maps) return;
    const overlays: any[] = [];

    // 1. Commute radius circle
    if (commuteTarget) {
      const circle = new google.maps.Circle({
        map,
        center: { lat: commuteTarget.lat, lng: commuteTarget.lng },
        radius: Math.max(500, commuteTarget.radiusKm * 1000),
        fillColor: '#F95C4B',
        fillOpacity: 0.1,
        strokeColor: '#F95C4B',
        strokeOpacity: 0.85,
        strokeWeight: 2,
      });
      overlays.push(circle);
    }

    // 2. Active land polygon (either draft polygon in wizard or selected land listing)
    const activePoly =
      polygonDrawMode && draftPolygon && draftPolygon.length >= 2
        ? draftPolygon
        : selectedListing &&
            selectedListing.rentalCategory === 'land' &&
            selectedListing.landBoundaryPolygon.length >= 3
          ? selectedListing.landBoundaryPolygon
          : [];

    if (activePoly.length >= 3) {
      const poly = new google.maps.Polygon({
        map,
        paths: activePoly,
        strokeColor: '#F95C4B',
        strokeOpacity: 0.95,
        strokeWeight: 2.5,
        fillColor: '#F95C4B',
        fillOpacity: 0.24,
      });
      overlays.push(poly);
    } else if (activePoly.length === 2) {
      const line = new google.maps.Polyline({
        map,
        path: activePoly,
        strokeColor: '#F95C4B',
        strokeOpacity: 0.9,
        strokeWeight: 2.5,
      });
      overlays.push(line);
    }

    return () => {
      overlays.forEach((ov) => ov.setMap(null));
    };
  }, [map, selectedListing, commuteTarget, polygonDrawMode, draftPolygon]);

  return (
    <div className="absolute top-3 right-3 z-30">
      <RadialOrbitMenu
        triggerIcon={<SlidersHorizontal className="w-4 h-4" />}
        triggerAriaLabel="Rental map controls"
        startDeg={98}
        endDeg={172}
        radius={66}
        triggerSize={46}
        satelliteSize={38}
        keepOpenOnSelect={true}
        satellites={[
          {
            id: 'zoom-in',
            icon: <Plus className="w-4 h-4" />,
            ariaLabel: 'Zoom in map',
            onSelect: () => {
              if (!map) return;
              const z = map.getZoom() ?? 10;
              map.setZoom(Math.min(18, z + 1));
            },
          },
          {
            id: 'zoom-out',
            icon: <Minus className="w-4 h-4" />,
            ariaLabel: 'Zoom out map',
            onSelect: () => {
              if (!map) return;
              const z = map.getZoom() ?? 10;
              map.setZoom(Math.max(6, z - 1));
            },
          },
          {
            id: 'recenter',
            icon: <Crosshair className="w-4 h-4" />,
            ariaLabel: 'Center map',
            onSelect: () => {
              if (!map) return;
              map.panTo(focusCenter || SRI_LANKA_DEFAULT_CENTER);
              map.setZoom(8);
            },
          },
        ]}
      />
    </div>
  );
};

const FallbackTileRentalMap: React.FC<RentalsHubMapProps> = ({
  listings,
  selectedListingId,
  hoveredListingId,
  onSelectListing,
  commuteMode,
  commuteTarget,
  onSetCommutePin,
  polygonDrawMode,
  draftPolygon = [],
  onAddPolygonPoint,
  focusCenter,
  heightClassName = 'h-[420px] lg:h-[600px]',
}) => {
  const { globalCurrency, exchangeData } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 640, height: 480 });
  const [center, setCenter] = useState<LatLngPoint>(
    focusCenter || (commuteTarget ? { lat: commuteTarget.lat, lng: commuteTarget.lng } : SRI_LANKA_DEFAULT_CENTER)
  );
  const [zoom, setZoom] = useState(focusCenter ? 14 : 8);
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; worldCenter: { x: number; y: number } }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    worldCenter: { x: 0, y: 0 },
  });

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === selectedListingId) || null,
    [listings, selectedListingId]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (focusCenter) {
      setCenter(focusCenter);
      setZoom((z) => (z < 14 ? 15 : z));
    } else if (selectedListing) {
      setCenter({ lat: selectedListing.latitude, lng: selectedListing.longitude });
      if (selectedListing.rentalCategory === 'land' && selectedListing.landBoundaryPolygon.length >= 3) {
        setZoom((z) => (z < 15 ? 16 : z));
      } else {
        setZoom((z) => (z < 11 ? 12 : z));
      }
    } else if (commuteTarget) {
      setCenter({ lat: commuteTarget.lat, lng: commuteTarget.lng });
      setZoom((z) => (z < 11 ? 12 : z));
    }
  }, [selectedListing, commuteTarget, focusCenter]);

  const worldCenter = useMemo(() => latLngToWorld(center.lat, center.lng, zoom), [center, zoom]);

  const tiles = useMemo(() => {
    const maxTileIdx = Math.pow(2, zoom) - 1;
    const minWorldX = worldCenter.x - size.width / 2;
    const maxWorldX = worldCenter.x + size.width / 2;
    const minWorldY = worldCenter.y - size.height / 2;
    const maxWorldY = worldCenter.y + size.height / 2;

    const minTx = Math.floor(minWorldX / TILE_SIZE);
    const maxTx = Math.floor(maxWorldX / TILE_SIZE);
    const minTy = Math.max(0, Math.floor(minWorldY / TILE_SIZE));
    const maxTy = Math.min(maxTileIdx, Math.floor(maxWorldY / TILE_SIZE));

    const out: Array<{ tx: number; ty: number; left: number; top: number; url: string }> = [];
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      for (let ty = minTy; ty <= maxTy; ty += 1) {
        const wrappedTx = ((tx % (maxTileIdx + 1)) + (maxTileIdx + 1)) % (maxTileIdx + 1);
        out.push({
          tx,
          ty,
          left: tx * TILE_SIZE - minWorldX,
          top: ty * TILE_SIZE - minWorldY,
          url: `https://tile.openstreetmap.org/${zoom}/${wrappedTx}/${ty}.png`,
        });
      }
    }
    return out;
  }, [worldCenter, size, zoom]);

  const projectPoint = (lat: number, lng: number) => {
    const w = latLngToWorld(lat, lng, zoom);
    return {
      x: size.width / 2 + (w.x - worldCenter.x),
      y: size.height / 2 + (w.y - worldCenter.y),
    };
  };

  const activePolygonPoints = useMemo(() => {
    if (polygonDrawMode && draftPolygon.length > 0) return draftPolygon;
    if (selectedListing && selectedListing.rentalCategory === 'land' && selectedListing.landBoundaryPolygon.length >= 3) {
      return selectedListing.landBoundaryPolygon;
    }
    return [];
  }, [polygonDrawMode, draftPolygon, selectedListing]);

  const landAreaMetrics = useMemo(
    () => (activePolygonPoints.length >= 3 ? calculatePolygonAreaMetrics(activePolygonPoints) : null),
    [activePolygonPoints]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      worldCenter: { ...worldCenter },
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) {
      dragRef.current.moved = true;
    }
    const nextWorldX = dragRef.current.worldCenter.x - dx;
    const nextWorldY = dragRef.current.worldCenter.y - dy;
    setCenter(worldToLatLng(nextWorldX, nextWorldY, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const wx = worldCenter.x + (px - size.width / 2);
      const wy = worldCenter.y + (py - size.height / 2);
      const clickedPt = worldToLatLng(wx, wy, zoom);

      if (polygonDrawMode && onAddPolygonPoint) {
        onAddPolygonPoint(clickedPt);
      } else if (commuteMode && onSetCommutePin) {
        onSetCommutePin(clickedPt);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        dragRef.current.active = false;
      }}
      className={`relative w-full ${heightClassName} overflow-hidden rounded-3xl bg-[#E8DEC8]/35 select-none touch-none shadow-[0_14px_34px_-12px_rgba(49,55,43,0.14)] ${
        polygonDrawMode || commuteMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      {/* OSM Base Tiles */}
      <div className="absolute inset-0">
        {tiles.map((t) => (
          <img
            key={`${zoom}-${t.tx}-${t.ty}`}
            src={t.url}
            alt=""
            draggable={false}
            className="absolute w-[256px] h-[256px] pointer-events-none opacity-95 contrast-[1.03]"
            style={{ left: t.left, top: t.top }}
          />
        ))}
      </div>

      {/* SVG Polygons & Commute Circles */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        {commuteTarget && (() => {
          const pt = projectPoint(commuteTarget.lat, commuteTarget.lng);
          const pxRadius = metersToPixelsAtLat(commuteTarget.radiusKm * 1000, commuteTarget.lat, zoom);
          return (
            <circle
              cx={pt.x}
              cy={pt.y}
              r={pxRadius}
              fill="#F95C4B"
              fillOpacity={0.11}
              stroke="#F95C4B"
              strokeWidth={2}
              strokeDasharray="6 4"
            />
          );
        })()}

        {activePolygonPoints.length >= 2 && (() => {
          const pts = activePolygonPoints.map((p) => {
            const proj = projectPoint(p.lat, p.lng);
            return `${proj.x},${proj.y}`;
          });
          return activePolygonPoints.length >= 3 ? (
            <polygon
              points={pts.join(' ')}
              fill="#F95C4B"
              fillOpacity={0.25}
              stroke="#F95C4B"
              strokeWidth={2.5}
            />
          ) : (
            <polyline points={pts.join(' ')} fill="none" stroke="#F95C4B" strokeWidth={2.5} />
          );
        })()}

        {polygonDrawMode &&
          draftPolygon.map((p, idx) => {
            const proj = projectPoint(p.lat, p.lng);
            return (
              <circle
                key={`poly-vertex-${idx}`}
                cx={proj.x}
                cy={proj.y}
                r={5.5}
                fill="#31372B"
                stroke="#FAF7EE"
                strokeWidth={2}
              />
            );
          })}
      </svg>

      {/* Commute Target Pin */}
      {commuteTarget && (() => {
        const pt = projectPoint(commuteTarget.lat, commuteTarget.lng);
        return (
          <div
            className="absolute -translate-x-1/2 -translate-y-full pointer-events-none z-20"
            style={{ left: pt.x, top: pt.y }}
          >
            <div className="px-2.5 py-1 rounded-full bg-[#F95C4B] text-[#FAF7EE] text-[10px] font-bold shadow-[0_8px_20px_-4px_rgba(249,92,75,0.6),0_0_0_2px_rgba(250,247,238,0.85)] flex items-center gap-1 whitespace-nowrap">
              <Navigation2 className="w-3 h-3" />
              <span>{commuteTarget.label} ({commuteTarget.radiusKm}km)</span>
            </div>
          </div>
        );
      })()}

      {/* Rental Price-Tag Pins */}
      {!polygonDrawMode &&
        listings.map((listing) => {
          const pt = projectPoint(listing.latitude, listing.longitude);
          if (pt.x < -80 || pt.x > size.width + 80 || pt.y < -80 || pt.y > size.height + 80) return null;
          const isActive = listing.id === selectedListingId || listing.id === hoveredListingId;
          const label = formatCompactPinPrice(
            listing.priceLkr,
            listing.billingUnit,
            globalCurrency.displayCurrency,
            exchangeData
          );
          return (
            <button
              key={listing.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectListing(listing);
              }}
              style={{ left: pt.x, top: pt.y }}
              className={`absolute -translate-x-1/2 -translate-y-full px-2.5 py-1 rounded-full font-mono text-[11px] font-bold transition-transform whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'z-30 bg-[#F95C4B] text-[#FAF7EE] scale-110 shadow-[0_10px_22px_-4px_rgba(249,92,75,0.6),0_0_0_2px_rgba(250,247,238,0.9)]'
                  : 'z-10 bg-[#31372B]/90 backdrop-blur-md text-[#FAF7EE] hover:bg-[#F95C4B] shadow-[0_8px_18px_-4px_rgba(49,55,43,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]'
              }`}
              aria-label={`${listing.title} ${label}`}
            >
              {label}
            </button>
          );
        })}

      {/* Compact Parcel Area Metric */}
      {landAreaMetrics && (
        <div className="absolute bottom-3 left-3 z-20 max-w-[240px] findora-glass rounded-xl px-3 py-2 text-xs text-[#31372B]">
          <div className="flex items-center gap-1.5 font-mono font-bold tabular-nums text-xs">
            <Layers className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>{landAreaMetrics.perches}p · {landAreaMetrics.acres} ac</span>
          </div>
          {selectedListing?.specifications?.road_access_ft > 0 && (
            <div className="text-[11px] text-[#5C6355] mt-0.5">
              {selectedListing.specifications.road_access_ft} ft · {String(selectedListing.specifications.zoning || 'mixed')}
            </div>
          )}
        </div>
      )}

      {/* Map Mode Hint */}
      {(polygonDrawMode || commuteMode) && (
        <div className="absolute top-3 left-3 z-20 findora-glass-dark px-3 py-1.5 rounded-xl text-xs font-medium">
          {polygonDrawMode
            ? `Trace parcel (${draftPolygon.length} pts)`
            : 'Tap map to drop commute pin'}
        </div>
      )}

      {/* Icon-Only Radial Map Controls */}
      <div className="absolute top-3 right-3 z-30">
        <RadialOrbitMenu
          triggerIcon={<SlidersHorizontal className="w-4 h-4" />}
          triggerAriaLabel="Rental map controls"
          startDeg={98}
          endDeg={172}
          radius={66}
          triggerSize={46}
          satelliteSize={38}
          keepOpenOnSelect={true}
          satellites={[
            {
              id: 'zoom-in',
              icon: <Plus className="w-4 h-4" />,
              ariaLabel: 'Zoom in map',
              onSelect: () => setZoom((z) => Math.min(18, z + 1)),
            },
            {
              id: 'zoom-out',
              icon: <Minus className="w-4 h-4" />,
              ariaLabel: 'Zoom out map',
              onSelect: () => setZoom((z) => Math.max(6, z - 1)),
            },
            {
              id: 'recenter',
              icon: <Crosshair className="w-4 h-4" />,
              ariaLabel: 'Center map',
              onSelect: () => {
                setCenter(SRI_LANKA_DEFAULT_CENTER);
                setZoom(8);
              },
            },
          ]}
        />
      </div>

      {/* OSM Attribution */}
      <div className="absolute bottom-2 right-2 z-10 px-2 py-0.5 rounded-lg bg-[#FAF7EE]/88 backdrop-blur-xs text-[10px] text-[#5C6355] pointer-events-none">
        © OpenStreetMap contributors
      </div>
    </div>
  );
};

export const RentalsHubMap: React.FC<RentalsHubMapProps> = (props) => {
  const { globalCurrency, exchangeData } = useApp();
  const mapsApiKey = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const mapsMapId = String(import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID').trim() || 'DEMO_MAP_ID';

  const selectedListing = useMemo(
    () => props.listings.find((l) => l.id === props.selectedListingId) || null,
    [props.listings, props.selectedListingId]
  );

  const activePolygon = useMemo(() => {
    if (props.polygonDrawMode && props.draftPolygon && props.draftPolygon.length >= 3) {
      return props.draftPolygon;
    }
    if (selectedListing && selectedListing.rentalCategory === 'land' && selectedListing.landBoundaryPolygon.length >= 3) {
      return selectedListing.landBoundaryPolygon;
    }
    return [];
  }, [props.polygonDrawMode, props.draftPolygon, selectedListing]);

  const landAreaMetrics = useMemo(
    () => (activePolygon.length >= 3 ? calculatePolygonAreaMetrics(activePolygon) : null),
    [activePolygon]
  );

  if (!mapsApiKey) {
    return <FallbackTileRentalMap {...props} />;
  }

  const defaultCenter =
    props.focusCenter ||
    (selectedListing
      ? { lat: selectedListing.latitude, lng: selectedListing.longitude }
      : props.commuteTarget
        ? { lat: props.commuteTarget.lat, lng: props.commuteTarget.lng }
        : SRI_LANKA_DEFAULT_CENTER);

  return (
    <div
      className={`relative w-full ${props.heightClassName || 'h-[420px] lg:h-[600px]'} overflow-hidden rounded-3xl bg-[#E8DEC8]/35 shadow-[0_14px_34px_-12px_rgba(49,55,43,0.14)]`}
    >
      <APIProvider apiKey={mapsApiKey}>
        <GoogleMap
          mapId={mapsMapId}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={defaultCenter}
          defaultZoom={props.focusCenter ? 14 : 8}
          gestureHandling="greedy"
          disableDefaultUI={true}
          streetViewControl={false}
          mapTypeControl={false}
          onClick={(ev: any) => {
            const lat = ev?.detail?.latLng?.lat;
            const lng = ev?.detail?.latLng?.lng;
            if (typeof lat !== 'number' || typeof lng !== 'number') return;
            const pt = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
            if (props.polygonDrawMode && props.onAddPolygonPoint) {
              props.onAddPolygonPoint(pt);
            } else if (props.commuteMode && props.onSetCommutePin) {
              props.onSetCommutePin(pt);
            }
          }}
        >
          <GoogleRentalOverlays
            selectedListing={selectedListing}
            commuteTarget={props.commuteTarget}
            polygonDrawMode={props.polygonDrawMode}
            draftPolygon={props.draftPolygon}
            focusCenter={props.focusCenter}
          />

          {props.commuteTarget && (
            <AdvancedMarker position={{ lat: props.commuteTarget.lat, lng: props.commuteTarget.lng }}>
              <div className="px-2.5 py-1 rounded-full bg-[#F95C4B] text-[#FAF7EE] text-[10px] font-bold shadow-[0_8px_20px_-4px_rgba(249,92,75,0.6),0_0_0_2px_rgba(250,247,238,0.85)] flex items-center gap-1 whitespace-nowrap">
                <Compass className="w-3 h-3" />
                <span>{props.commuteTarget.label} ({props.commuteTarget.radiusKm}km)</span>
              </div>
            </AdvancedMarker>
          )}

          {props.polygonDrawMode &&
            (props.draftPolygon || []).map((pt, idx) => (
              <AdvancedMarker key={`draft-corner-${idx}`} position={pt}>
                <div className="w-3.5 h-3.5 rounded-full bg-[#31372B] shadow-[0_2px_8px_rgba(49,55,43,0.4),0_0_0_2px_rgba(250,247,238,0.9)]" />
              </AdvancedMarker>
            ))}

          {!props.polygonDrawMode &&
            props.listings.map((listing) => {
              const isActive = listing.id === props.selectedListingId || listing.id === props.hoveredListingId;
              const label = formatCompactPinPrice(
                listing.priceLkr,
                listing.billingUnit,
                globalCurrency.displayCurrency,
                exchangeData
              );
              return (
                <AdvancedMarker
                  key={listing.id}
                  position={{ lat: listing.latitude, lng: listing.longitude }}
                  onClick={() => props.onSelectListing(listing)}
                >
                  <button
                    type="button"
                    className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-bold transition-transform whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-[#F95C4B] text-[#FAF7EE] scale-110 shadow-[0_10px_24px_-4px_rgba(249,92,75,0.6),0_0_0_2px_rgba(250,247,238,0.9)]'
                        : 'bg-[#31372B]/90 backdrop-blur-md text-[#FAF7EE] hover:bg-[#F95C4B] shadow-[0_8px_18px_-4px_rgba(49,55,43,0.45),inset_0_1px_0_rgba(255,255,255,0.2)]'
                    }`}
                  >
                    {label}
                  </button>
                </AdvancedMarker>
              );
            })}
        </GoogleMap>
      </APIProvider>

      {(props.polygonDrawMode || props.commuteMode) && (
        <div className="absolute top-3 left-3 z-20 findora-glass-dark px-3 py-1.5 rounded-xl text-xs font-medium pointer-events-none">
          {props.polygonDrawMode
            ? `Trace parcel (${props.draftPolygon?.length || 0} pts)`
            : 'Tap map to drop commute pin'}
        </div>
      )}

      {landAreaMetrics && (
        <div className="absolute bottom-3 left-3 z-20 max-w-[240px] findora-glass rounded-xl px-3 py-2 text-xs text-[#31372B]">
          <div className="flex items-center gap-1.5 font-mono font-bold tabular-nums text-xs">
            <Layers className="w-3.5 h-3.5 text-[#F95C4B]" />
            <span>{landAreaMetrics.perches}p · {landAreaMetrics.acres} ac</span>
          </div>
          {selectedListing?.specifications?.road_access_ft > 0 && (
            <div className="text-[11px] text-[#5C6355] mt-0.5">
              {selectedListing.specifications.road_access_ft} ft · {String(selectedListing.specifications.zoning || 'mixed')}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
