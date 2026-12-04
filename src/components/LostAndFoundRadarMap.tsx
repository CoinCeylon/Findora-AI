import React, { useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, Map as GoogleMap, AdvancedMarker, useMap } from '@vis.gl/react-google-maps';
import { Crosshair, Minus, Plus, Route as RouteIcon, SlidersHorizontal } from 'lucide-react';
import type { LostFoundItem, RouteLatLngPoint } from '../services/lostAndFoundService';
import { RadialOrbitMenu } from './RadialOrbitMenu';

declare const google: any;

const SRI_LANKA_DEFAULT_CENTER = { lat: 6.9271, lng: 79.8612 };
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
  return Math.max(14, Math.min(260, meters / metersPerPixel));
};

export interface LostAndFoundRadarMapProps {
  items: LostFoundItem[];
  selectedItemId: string | null;
  onSelectItem: (item: LostFoundItem) => void;
  routeDrawMode?: boolean;
  draftRoutePoints?: RouteLatLngPoint[];
  onAddRoutePoint?: (pt: RouteLatLngPoint) => void;
  focusCenter?: { lat: number; lng: number } | null;
  heightClassName?: string;
}

const GoogleRadarOverlays: React.FC<{
  selectedItem: LostFoundItem | null;
  routeDrawMode?: boolean;
  draftRoutePoints?: RouteLatLngPoint[];
  focusCenter?: { lat: number; lng: number } | null;
}> = ({ selectedItem, routeDrawMode, draftRoutePoints, focusCenter }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (selectedItem && selectedItem.latitude !== null && selectedItem.longitude !== null) {
      map.panTo({ lat: selectedItem.latitude, lng: selectedItem.longitude });
      const targetZoom = selectedItem.routePolyline.length > 1 ? 12 : 14;
      const currentZoom = map.getZoom();
      if (typeof currentZoom === 'number' && currentZoom < 11) {
        map.setZoom(targetZoom);
      }
    } else if (focusCenter) {
      map.panTo(focusCenter);
    }
  }, [map, selectedItem, focusCenter]);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google?.maps) return;
    const overlays: any[] = [];

    if (selectedItem && selectedItem.latitude !== null && selectedItem.longitude !== null) {
      const isLost = selectedItem.type === 'lost';
      const circle = new google.maps.Circle({
        map,
        center: { lat: selectedItem.latitude, lng: selectedItem.longitude },
        radius: Math.max(100, selectedItem.radiusMeters || 1000),
        fillColor: isLost ? '#F95C4B' : '#10B981',
        fillOpacity: 0.14,
        strokeColor: isLost ? '#F95C4B' : '#10B981',
        strokeOpacity: 0.85,
        strokeWeight: 2,
      });
      overlays.push(circle);
    }

    const activePolyline =
      routeDrawMode && draftRoutePoints && draftRoutePoints.length >= 2
        ? draftRoutePoints
        : selectedItem && selectedItem.routePolyline && selectedItem.routePolyline.length >= 2
          ? selectedItem.routePolyline
          : [];

    if (activePolyline.length >= 2) {
      const line = new google.maps.Polyline({
        map,
        path: activePolyline,
        geodesic: true,
        strokeColor: routeDrawMode ? '#31372B' : selectedItem?.type === 'found' ? '#10B981' : '#F95C4B',
        strokeOpacity: 0.92,
        strokeWeight: 3.5,
      });
      overlays.push(line);
    }

    return () => {
      overlays.forEach((ov) => ov.setMap(null));
    };
  }, [map, selectedItem, routeDrawMode, draftRoutePoints]);

  return (
    <div className="absolute top-3 right-3 z-30">
      <RadialOrbitMenu
        triggerIcon={<SlidersHorizontal className="w-4 h-4" />}
        triggerAriaLabel="Radar map controls"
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
            ariaLabel: 'Zoom in radar',
            onSelect: () => {
              if (!map) return;
              const z = map.getZoom() ?? 12;
              map.setZoom(Math.min(18, z + 1));
            },
          },
          {
            id: 'zoom-out',
            icon: <Minus className="w-4 h-4" />,
            ariaLabel: 'Zoom out radar',
            onSelect: () => {
              if (!map) return;
              const z = map.getZoom() ?? 12;
              map.setZoom(Math.max(7, z - 1));
            },
          },
          {
            id: 'recenter',
            icon: <Crosshair className="w-4 h-4" />,
            ariaLabel: 'Recenter map',
            onSelect: () => {
              if (!map) return;
              map.panTo(focusCenter || SRI_LANKA_DEFAULT_CENTER);
              map.setZoom(11);
            },
          },
        ]}
      />
    </div>
  );
};

const FallbackTileRadarMap: React.FC<LostAndFoundRadarMapProps> = ({
  items,
  selectedItemId,
  onSelectItem,
  routeDrawMode,
  draftRoutePoints = [],
  onAddRoutePoint,
  focusCenter,
  heightClassName = 'h-[440px] lg:h-[620px]',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 640, height: 500 });
  const [zoom, setZoom] = useState(11);
  const [center, setCenter] = useState<{ lat: number; lng: number }>(
    focusCenter || SRI_LANKA_DEFAULT_CENTER
  );

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) || null,
    [items, selectedItemId]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (selectedItem && selectedItem.latitude !== null && selectedItem.longitude !== null) {
      setCenter({ lat: selectedItem.latitude, lng: selectedItem.longitude });
      if (zoom < 12) setZoom(selectedItem.routePolyline.length > 1 ? 12 : 13);
    }
  }, [selectedItem?.id]);

  useEffect(() => {
    if (focusCenter && !selectedItem) {
      setCenter(focusCenter);
    }
  }, [focusCenter?.lat, focusCenter?.lng]);

  const centerWorld = useMemo(() => latLngToWorld(center.lat, center.lng, zoom), [center, zoom]);

  const projectPoint = (lat: number, lng: number) => {
    const pt = latLngToWorld(lat, lng, zoom);
    return {
      x: size.width / 2 + (pt.x - centerWorld.x),
      y: size.height / 2 + (pt.y - centerWorld.y),
    };
  };

  const tiles = useMemo(() => {
    const minWorldX = centerWorld.x - size.width / 2;
    const minWorldY = centerWorld.y - size.height / 2;
    const maxWorldX = centerWorld.x + size.width / 2;
    const maxWorldY = centerWorld.y + size.height / 2;

    const startTileX = Math.floor(minWorldX / TILE_SIZE);
    const endTileX = Math.floor(maxWorldX / TILE_SIZE);
    const startTileY = Math.floor(minWorldY / TILE_SIZE);
    const endTileY = Math.floor(maxWorldY / TILE_SIZE);
    const maxTiles = Math.pow(2, zoom);

    const list: Array<{ key: string; url: string; left: number; top: number }> = [];
    for (let tx = startTileX; tx <= endTileX; tx++) {
      for (let ty = startTileY; ty <= endTileY; ty++) {
        if (ty < 0 || ty >= maxTiles) continue;
        const wrappedX = ((tx % maxTiles) + maxTiles) % maxTiles;
        const left = tx * TILE_SIZE - minWorldX;
        const top = ty * TILE_SIZE - minWorldY;
        list.push({
          key: `${zoom}-${wrappedX}-${ty}-${tx}`,
          url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
          left,
          top,
        });
      }
    }
    return list;
  }, [centerWorld, size, zoom]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!routeDrawMode || !onAddRoutePoint || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const worldX = centerWorld.x + (clickX - size.width / 2);
    const worldY = centerWorld.y + (clickY - size.height / 2);
    onAddRoutePoint(worldToLatLng(worldX, worldY, zoom));
  };

  const activePolyline =
    routeDrawMode && draftRoutePoints.length > 0
      ? draftRoutePoints
      : selectedItem?.routePolyline || [];

  const polylineSvgPoints = activePolyline
    .map((pt) => {
      const p = projectPoint(pt.lat, pt.lng);
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const selectedCircle =
    selectedItem && selectedItem.latitude !== null && selectedItem.longitude !== null
      ? {
          ...projectPoint(selectedItem.latitude, selectedItem.longitude),
          radiusPx: metersToPixelsAtLat(selectedItem.radiusMeters || 1000, selectedItem.latitude, zoom),
          color: selectedItem.type === 'lost' ? '#F95C4B' : '#10B981',
        }
      : null;

  return (
    <div
      ref={containerRef}
      onClick={handleCanvasClick}
      className={`relative w-full ${heightClassName} overflow-hidden rounded-3xl bg-[#E8DEC8]/35 select-none shadow-[0_14px_34px_-12px_rgba(49,55,43,0.14)] ${
        routeDrawMode ? 'cursor-crosshair' : 'cursor-default'
      }`}
    >
      {/* OSM Base Tiles */}
      <div className="absolute inset-0 pointer-events-none opacity-95">
        {tiles.map((t) => (
          <img
            key={t.key}
            src={t.url}
            alt=""
            draggable={false}
            className="absolute w-[256px] h-[256px] max-w-none"
            style={{ left: `${t.left}px`, top: `${t.top}px` }}
          />
        ))}
      </div>

      {/* SVG Geo-Fence Circle & Transit Route Polyline Overlay */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
        {selectedCircle && (
          <circle
            cx={selectedCircle.x}
            cy={selectedCircle.y}
            r={selectedCircle.radiusPx}
            fill={selectedCircle.color}
            fillOpacity={0.14}
            stroke={selectedCircle.color}
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )}
        {activePolyline.length >= 2 && (
          <polyline
            points={polylineSvgPoints}
            fill="none"
            stroke={routeDrawMode ? '#31372B' : selectedItem?.type === 'found' ? '#10B981' : '#F95C4B'}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {activePolyline.map((pt, idx) => {
          const p = projectPoint(pt.lat, pt.lng);
          return (
            <circle
              key={`wp-${idx}`}
              cx={p.x}
              cy={p.y}
              r={5}
              fill="#FAF7EE"
              stroke="#31372B"
              strokeWidth={2}
            />
          );
        })}
      </svg>

      {/* Item Radar Markers */}
      {!routeDrawMode &&
        items.map((item) => {
          if (item.latitude === null || item.longitude === null) return null;
          const pos = projectPoint(item.latitude, item.longitude);
          if (pos.x < -30 || pos.x > size.width + 30 || pos.y < -30 || pos.y > size.height + 30) return null;
          const isSelected = item.id === selectedItemId;
          const isLost = item.type === 'lost';
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectItem(item);
              }}
              style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-20 group focus:outline-none cursor-pointer"
              title={`${item.type.toUpperCase()}: ${item.title}`}
            >
              {isLost && (
                <span className="absolute inset-0 -m-1.5 rounded-full bg-[#F95C4B]/35 animate-ping" />
              )}
              <span
                className={`relative flex items-center justify-center rounded-full shadow-[0_4px_12px_rgba(49,55,43,0.4),0_0_0_2px_rgba(250,247,238,0.92)] transition-transform ${
                  isSelected ? 'w-7 h-7 scale-115 shadow-[0_0_0_3px_rgba(49,55,43,0.85),0_6px_16px_rgba(49,55,43,0.45)]' : 'w-5 h-5 group-hover:scale-110'
                } ${isLost ? 'bg-[#F95C4B]' : 'bg-[#10B981]'}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#FAF7EE]" />
              </span>
            </button>
          );
        })}

      {/* Icon-Only Radial Map Controls */}
      <div className="absolute top-3 right-3 z-30">
        <RadialOrbitMenu
          triggerIcon={<SlidersHorizontal className="w-4 h-4" />}
          triggerAriaLabel="Radar map controls"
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
              ariaLabel: 'Zoom in radar',
              onSelect: () => setZoom((z) => Math.min(17, z + 1)),
            },
            {
              id: 'zoom-out',
              icon: <Minus className="w-4 h-4" />,
              ariaLabel: 'Zoom out radar',
              onSelect: () => setZoom((z) => Math.max(7, z - 1)),
            },
            {
              id: 'recenter',
              icon: <Crosshair className="w-4 h-4" />,
              ariaLabel: 'Recenter map',
              onSelect: () => {
                setCenter(SRI_LANKA_DEFAULT_CENTER);
                setZoom(11);
              },
            },
          ]}
        />
      </div>

      {/* Minimal Legend Indicator */}
      <div className="absolute bottom-3 left-3 z-30 findora-glass rounded-xl px-3 py-1.5 text-[11px] font-mono tabular-nums text-[#31372B] flex items-center gap-3">
        {routeDrawMode ? (
          <span className="flex items-center gap-1.5 font-semibold">
            <RouteIcon className="w-3.5 h-3.5 text-[#C93B2B]" />
            {draftRoutePoints.length} pts
          </span>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F95C4B] inline-block" />
              Lost
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] inline-block" />
              Found
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export const LostAndFoundRadarMap: React.FC<LostAndFoundRadarMapProps> = (props) => {
  const apiKey = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const mapsMapId = String(import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || '').trim() || 'DEMO_MAP_ID';

  const selectedItem = useMemo(
    () => props.items.find((i) => i.id === props.selectedItemId) || null,
    [props.items, props.selectedItemId]
  );

  if (!apiKey) {
    return <FallbackTileRadarMap {...props} />;
  }

  const defaultCenter =
    selectedItem && selectedItem.latitude !== null && selectedItem.longitude !== null
      ? { lat: selectedItem.latitude, lng: selectedItem.longitude }
      : props.focusCenter || SRI_LANKA_DEFAULT_CENTER;

  return (
    <div className={`relative w-full ${props.heightClassName || 'h-[440px] lg:h-[620px]'} rounded-3xl overflow-hidden bg-[#E8DEC8]/35 shadow-[0_14px_34px_-12px_rgba(49,55,43,0.14)]`}>
      <APIProvider apiKey={apiKey}>
        <GoogleMap
          defaultCenter={defaultCenter}
          defaultZoom={12}
          mapId={mapsMapId}
          gestureHandling="greedy"
          disableDefaultUI={true}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={(ev: any) => {
            if (!props.routeDrawMode || !props.onAddRoutePoint) return;
            const latLng = ev?.detail?.latLng;
            if (latLng && Number.isFinite(latLng.lat) && Number.isFinite(latLng.lng)) {
              props.onAddRoutePoint({
                lat: Number(latLng.lat.toFixed(6)),
                lng: Number(latLng.lng.toFixed(6)),
              });
            }
          }}
          style={{ width: '100%', height: '100%' }}
        >
          <GoogleRadarOverlays
            selectedItem={selectedItem}
            routeDrawMode={props.routeDrawMode}
            draftRoutePoints={props.draftRoutePoints}
            focusCenter={props.focusCenter}
          />

          {!props.routeDrawMode &&
            props.items.map((item) => {
              if (item.latitude === null || item.longitude === null) return null;
              const isSelected = item.id === props.selectedItemId;
              const isLost = item.type === 'lost';
              return (
                <AdvancedMarker
                  key={item.id}
                  position={{ lat: item.latitude, lng: item.longitude }}
                  title={`${item.type.toUpperCase()}: ${item.title}`}
                  onClick={() => props.onSelectItem(item)}
                >
                  <div className="relative flex items-center justify-center cursor-pointer">
                    {isLost && (
                      <span className="absolute -inset-1.5 rounded-full bg-[#F95C4B]/35 animate-ping" />
                    )}
                    <div
                      className={`relative flex items-center justify-center rounded-full shadow-[0_4px_12px_rgba(49,55,43,0.4),0_0_0_2px_rgba(250,247,238,0.92)] transition-transform ${
                        isSelected ? 'w-7 h-7 scale-115 shadow-[0_0_0_3px_rgba(49,55,43,0.85),0_6px_16px_rgba(49,55,43,0.45)]' : 'w-5 h-5'
                      } ${isLost ? 'bg-[#F95C4B]' : 'bg-[#10B981]'}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#FAF7EE]" />
                    </div>
                  </div>
                </AdvancedMarker>
              );
            })}

          {props.routeDrawMode &&
            (props.draftRoutePoints || []).map((pt, idx) => (
              <AdvancedMarker key={`draft-wp-${idx}`} position={pt}>
                <div className="w-5 h-5 rounded-full bg-[#31372B] text-[#FAF7EE] text-[10px] font-mono font-bold flex items-center justify-center shadow-[0_2px_8px_rgba(49,55,43,0.45),0_0_0_1.5px_rgba(250,247,238,0.9)]">
                  {idx + 1}
                </div>
              </AdvancedMarker>
            ))}
        </GoogleMap>
      </APIProvider>

      <div className="absolute bottom-3 left-3 z-20 findora-glass rounded-xl px-3 py-1.5 text-[11px] font-mono tabular-nums text-[#31372B] flex items-center gap-3 pointer-events-none">
        {props.routeDrawMode ? (
          <span className="flex items-center gap-1.5 font-semibold">
            <RouteIcon className="w-3.5 h-3.5 text-[#C93B2B]" />
            {props.draftRoutePoints?.length || 0} pts
          </span>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F95C4B] inline-block" />
              Lost
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] inline-block" />
              Found
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export default LostAndFoundRadarMap;
