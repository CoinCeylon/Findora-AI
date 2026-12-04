import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';

export interface RadialOrbitSatellite {
  id: string;
  icon: React.ReactNode;
  ariaLabel: string;
  active?: boolean;
  /** Optional dot-only indicator count (e.g., speed tier pips — strictly zero text) */
  dotsTotal?: number;
  dotsActive?: number;
  disabled?: boolean;
  onSelect: () => void;
}

export interface RadialOrbitMenuProps {
  satellites: RadialOrbitSatellite[];
  triggerIcon: React.ReactNode;
  triggerAriaLabel: string;
  /** Start angle in degrees (standard screen coords: -180 = left, -90 = up, 0 = right) */
  startDeg?: number;
  /** End angle in degrees */
  endDeg?: number;
  /** Orbit radius in pixels */
  radius?: number;
  /** Trigger orb diameter in pixels (default 54) */
  triggerSize?: number;
  /** Satellite circle diameter in pixels (default 44) */
  satelliteSize?: number;
  /** Disable backdrop-filter when layered directly above an active WebGL canvas */
  overWebGL?: boolean;
  /** Keep open after tapping a satellite (useful for cycling speed/angles) */
  keepOpenOnSelect?: boolean;
  /** Keep the trigger icon visible and smoothly rotate it 45deg when expanded */
  rotateIconOnOpen?: boolean;
  /** Render a subtle Coral indicator dot on the master circular orb */
  showActiveDot?: boolean;
  className?: string;
}

const LONG_PRESS_MS = 220;
const DRAG_DEADZONE_PX = 24;
const MAGNET_RADIUS_PX = 42;

export const RadialOrbitMenu: React.FC<RadialOrbitMenuProps> = ({
  satellites,
  triggerIcon,
  triggerAriaLabel,
  startDeg = -170,
  endDeg = -10,
  radius = 84,
  triggerSize = 54,
  satelliteSize = 44,
  overWebGL = false,
  keepOpenOnSelect = false,
  rotateIconOnOpen = false,
  showActiveDot = false,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const lastVibratedIdxRef = useRef<number | null>(null);
  const hubCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  // Dismiss on Escape or outside pointerdown
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setHoveredIdx(null);
      }
    };
    const onOutsidePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target || !containerRef.current) return;
      if (!containerRef.current.contains(target)) {
        setIsOpen(false);
        setHoveredIdx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onOutsidePointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onOutsidePointerDown, true);
    };
  }, [isOpen]);

  const coords = useMemo(() => {
    const count = satellites.length;
    if (count === 0) return [];
    if (count === 1) {
      const midRad = (((startDeg + endDeg) / 2) * Math.PI) / 180;
      return [{ x: Math.round(Math.cos(midRad) * radius), y: Math.round(Math.sin(midRad) * radius) }];
    }
    const step = (endDeg - startDeg) / (count - 1);
    return satellites.map((_, i) => {
      const rad = ((startDeg + i * step) * Math.PI) / 180;
      return {
        x: Math.round(Math.cos(rad) * radius),
        y: Math.round(Math.sin(rad) * radius),
      };
    });
  }, [satellites, startDeg, endDeg, radius]);

  const findNearestSatellite = useCallback(
    (clientX: number, clientY: number): number | null => {
      const { x: cx, y: cy } = hubCenterRef.current;
      const distHub = Math.hypot(clientX - cx, clientY - cy);
      if (distHub < DRAG_DEADZONE_PX || distHub > radius + 72) return null;

      let bestIdx: number | null = null;
      let bestDist = Infinity;
      for (let i = 0; i < coords.length; i++) {
        if (satellites[i]?.disabled) continue;
        const sx = cx + coords[i].x;
        const sy = cy + coords[i].y;
        const d = Math.hypot(clientX - sx, clientY - sy);
        if (d <= MAGNET_RADIUS_PX && d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return bestIdx;
    },
    [coords, radius, satellites]
  );

  const clearTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleTriggerPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const rect = e.currentTarget.getBoundingClientRect();
    hubCenterRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };

    activePointerIdRef.current = e.pointerId;
    longPressTriggeredRef.current = false;
    suppressNextClickRef.current = false;
    lastVibratedIdxRef.current = null;

    clearTimer();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setIsOpen(true);
      navigator.vibrate?.(12);
    }, LONG_PRESS_MS);
  };

  const handleTriggerPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (!longPressTriggeredRef.current) return;
    const hit = findNearestSatellite(e.clientX, e.clientY);
    if (hit !== hoveredIdx) {
      setHoveredIdx(hit);
      if (hit !== null && lastVibratedIdxRef.current !== hit) {
        lastVibratedIdxRef.current = hit;
        navigator.vibrate?.(10);
      } else if (hit === null) {
        lastVibratedIdxRef.current = null;
      }
    }
  };

  const handleTriggerPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    clearTimer();

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const wasLongPress = longPressTriggeredRef.current;
    const targetIdx = wasLongPress ? findNearestSatellite(e.clientX, e.clientY) ?? hoveredIdx : null;

    activePointerIdRef.current = null;
    longPressTriggeredRef.current = false;
    lastVibratedIdxRef.current = null;

    if (wasLongPress) {
      suppressNextClickRef.current = true;
      if (targetIdx !== null && satellites[targetIdx] && !satellites[targetIdx].disabled) {
        satellites[targetIdx].onSelect();
        if (!keepOpenOnSelect) {
          setIsOpen(false);
        }
      }
      setHoveredIdx(null);
    } else {
      suppressNextClickRef.current = true;
      setIsOpen((prev) => !prev);
      setHoveredIdx(null);
    }
  };

  const handleTriggerPointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    clearTimer();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    activePointerIdRef.current = null;
    longPressTriggeredRef.current = false;
    setHoveredIdx(null);
  };

  const handleTriggerClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    setIsOpen((prev) => !prev);
    setHoveredIdx(null);
  };

  const halfSat = satelliteSize / 2;

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: triggerSize, height: triggerSize }}
    >
      {/* Icon-Only Circular Satellites */}
      {satellites.map((sat, idx) => {
        const pt = coords[idx] || { x: 0, y: 0 };
        const isHovered = hoveredIdx === idx;
        const isHighlighted = isHovered || Boolean(sat.active);
        const scale = !isOpen ? 0.25 : isHovered ? 1.2 : 1;
        const tx = isOpen ? pt.x : 0;
        const ty = isOpen ? pt.y : 0;
        const delayMs = isOpen && !prefersReducedMotion ? idx * 24 : 0;

        return (
          <button
            key={sat.id}
            type="button"
            disabled={sat.disabled}
            tabIndex={isOpen ? 0 : -1}
            aria-label={sat.ariaLabel}
            aria-pressed={sat.active}
            onClick={(e) => {
              e.stopPropagation();
              if (sat.disabled) return;
              sat.onSelect();
              if (!keepOpenOnSelect) {
                setIsOpen(false);
              }
            }}
            style={{
              width: satelliteSize,
              height: satelliteSize,
              marginLeft: -halfSat,
              marginTop: -halfSat,
              transform: `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`,
              opacity: isOpen ? 1 : 0,
              pointerEvents: isOpen ? 'auto' : 'none',
              transitionProperty: 'transform, opacity, background-color, border-color, box-shadow',
              transitionDuration: prefersReducedMotion ? '0ms' : '240ms',
              transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              transitionDelay: `${delayMs}ms`,
              boxShadow: isHovered
                ? '0 14px 28px -6px rgba(249, 92, 75, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.45)'
                : isHighlighted
                  ? '0 10px 22px -6px rgba(249, 92, 75, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.35)'
                  : '0 10px 24px -8px rgba(34, 38, 30, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.72)',
            }}
            className={`absolute left-1/2 top-1/2 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] ${
              overWebGL ? '' : 'backdrop-blur-2xl'
            } ${
              isHighlighted
                ? 'bg-[#F95C4B]/92 text-[#FAF7EE] z-20'
                : overWebGL
                  ? 'bg-[#FAF7EE]/85 text-[#31372B] hover:bg-[#FAF7EE] z-10'
                  : 'bg-[#FAF7EE]/58 text-[#31372B] hover:bg-[#FAF7EE]/85 z-10'
            }`}
          >
            <span className={sat.dotsTotal ? '-translate-y-[2px]' : ''}>{sat.icon}</span>

            {/* Strictly Dot-Only Active Tier Indicator (Zero Text) */}
            {sat.dotsTotal && sat.dotsTotal > 0 ? (
              <span
                aria-hidden="true"
                className="absolute bottom-[5px] left-1/2 -translate-x-1/2 flex items-center gap-[2.5px]"
              >
                {Array.from({ length: sat.dotsTotal }).map((_, dotIdx) => {
                  const filled = dotIdx < (sat.dotsActive ?? 0);
                  return (
                    <span
                      key={dotIdx}
                      className={`w-[3.5px] h-[3.5px] rounded-full ${
                        filled
                          ? isHighlighted
                            ? 'bg-[#FAF7EE]'
                            : 'bg-[#F95C4B]'
                          : isHighlighted
                            ? 'bg-[#FAF7EE]/35'
                            : 'bg-[#31372B]/22'
                      }`}
                    />
                  );
                })}
              </span>
            ) : null}
          </button>
        );
      })}

      {/* Master Floating Control Orb */}
      <button
        ref={triggerRef}
        type="button"
        aria-label={isOpen ? `Close ${triggerAriaLabel}` : triggerAriaLabel}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onPointerDown={handleTriggerPointerDown}
        onPointerMove={handleTriggerPointerMove}
        onPointerUp={handleTriggerPointerUp}
        onPointerCancel={handleTriggerPointerCancel}
        onClick={handleTriggerClick}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          width: triggerSize,
          height: triggerSize,
          boxShadow: isOpen
            ? 'inset 0 1px 0 rgba(250, 247, 238, 0.30), 0 0 22px rgba(249, 92, 75, 0.34), 0 16px 36px -10px rgba(24, 28, 21, 0.62)'
            : 'inset 0 1px 0 rgba(250, 247, 238, 0.24), 0 14px 30px -10px rgba(24, 28, 21, 0.52), 0 6px 20px -4px rgba(249, 92, 75, 0.28)',
        }}
        className={`relative z-30 rounded-full flex items-center justify-center touch-none cursor-pointer text-[#FAF7EE] transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B] ${
          overWebGL ? 'bg-[#31372B]/86' : 'bg-[#31372B]/76 backdrop-blur-2xl'
        } ${isOpen ? 'scale-95' : 'active:scale-95'}`}
      >
        {showActiveDot && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#F95C4B] shadow-[0_0_6px_rgba(249,92,75,0.9)]"
          />
        )}
        <span
          className={`transition-transform duration-250 flex items-center justify-center ${
            rotateIconOnOpen ? (isOpen ? 'rotate-45' : 'rotate-0') : isOpen ? 'rotate-90' : 'rotate-0'
          }`}
        >
          {rotateIconOnOpen ? triggerIcon : isOpen ? <X className="w-5 h-5" strokeWidth={2.1} /> : triggerIcon}
        </span>
      </button>
    </div>
  );
};

export default RadialOrbitMenu;
