import React, { useEffect } from 'react';
import { Store, Check, MapPin } from 'lucide-react';

export interface PinConfirmationAnimationProps {
  address?: string;
  lat: number;
  lng: number;
  isStorePin?: boolean;
  onAnimationComplete: () => void;
}

export const PinConfirmationAnimation: React.FC<PinConfirmationAnimationProps> = ({
  address,
  lat,
  lng,
  isStorePin = false,
  onAnimationComplete,
}) => {
  useEffect(() => {
    // Respect prefers-reduced-motion by shortening or skipping the animation duration
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = prefersReduced ? 300 : 950;

    const timer = setTimeout(() => {
      onAnimationComplete();
    }, duration);

    return () => clearTimeout(timer);
  }, [onAnimationComplete]);

  return (
    <div
      className="absolute inset-0 z-40 flex flex-col items-center justify-center p-6 bg-[#FAF7EE]/95 backdrop-blur-md select-none text-center rounded-2xl"
      role="status"
      aria-live="polite"
      aria-label={isStorePin ? 'Store pin confirmed' : 'Location selected'}
    >
      {/* Embedded CSS Animations for High-Performance Line-Art Drops and Ripples */}
      <style>{`
        @keyframes pinDrop {
          0% {
            opacity: 0;
            transform: translateY(-48px) scale(1.2);
          }
          50% {
            opacity: 1;
            transform: translateY(2px) scale(0.9, 1.15);
          }
          75% {
            transform: translateY(-6px) scale(1.05, 0.95);
          }
          100% {
            opacity: 1;
            transform: translateY(0px) scale(1);
          }
        }

        @keyframes rippleExpand1 {
          0% {
            r: 4px;
            opacity: 0.9;
            stroke-width: 2px;
          }
          100% {
            r: 38px;
            opacity: 0;
            stroke-width: 1px;
          }
        }

        @keyframes rippleExpand2 {
          0% {
            r: 4px;
            opacity: 0.8;
            stroke-width: 2px;
          }
          100% {
            r: 58px;
            opacity: 0;
            stroke-width: 0.75px;
          }
        }

        @keyframes routeDashDraw {
          0% {
            stroke-dashoffset: 80;
            opacity: 0;
          }
          30% {
            opacity: 1;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 0.85;
          }
        }

        @keyframes checkPop {
          0% {
            transform: scale(0);
            opacity: 0;
          }
          60% {
            transform: scale(1.25);
            opacity: 1;
          }
          100% {
            transform: scale(1);
            opacity: 1;
          }
        }

        .anim-pin-drop {
          animation: pinDrop 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          transform-origin: 120px 115px;
        }

        .anim-ripple-1 {
          animation: rippleExpand1 0.85s cubic-bezier(0.16, 1, 0.3, 1) 0.25s forwards;
        }

        .anim-ripple-2 {
          animation: rippleExpand2 0.85s cubic-bezier(0.16, 1, 0.3, 1) 0.38s forwards;
        }

        .anim-route-path {
          stroke-dasharray: 6 5;
          animation: routeDashDraw 0.6s ease-out 0.25s forwards;
        }

        .anim-check-pop {
          animation: checkPop 0.4s cubic-bezier(0.16, 1, 0.3, 1) 0.35s forwards;
        }

        @media (prefers-reduced-motion: reduce) {
          .anim-pin-drop,
          .anim-ripple-1,
          .anim-ripple-2,
          .anim-route-path,
          .anim-check-pop {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>

      {/* Centerpiece Vector Line-Art Graphic */}
      <div className="relative w-64 h-36 flex items-center justify-center">
        <svg
          viewBox="0 0 240 140"
          className="w-full h-full overflow-visible"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Target Ripples / Impact Rings radiating from point of pin (120, 114) */}
          <circle
            cx="120"
            cy="114"
            r="4"
            stroke="#31372B"
            strokeWidth="1.5"
            className="anim-ripple-1"
          />
          <circle
            cx="120"
            cy="114"
            r="4"
            stroke="#31372B"
            strokeWidth="1.2"
            className="anim-ripple-2"
          />

          {/* Target Base Ground Ellipse */}
          <ellipse
            cx="120"
            cy="114"
            rx="14"
            ry="4.5"
            stroke="#31372B"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />
          <circle cx="120" cy="114" r="2.5" fill="#31372B" />

          {/* If delivery location: show dashed route connecting to a local store */}
          {!isStorePin && (
            <g>
              {/* Route line curving towards local shop */}
              <path
                d="M 120 114 C 145 110, 160 85, 185 85"
                stroke="#31372B"
                strokeWidth="1.8"
                strokeLinecap="round"
                className="anim-route-path"
              />
              {/* Minimalist Local Shop Icon at destination */}
              <g transform="translate(182, 68)">
                <path
                  d="M 2 8 L 26 8 L 24 16 L 4 16 Z"
                  stroke="#31372B"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  fill="#FAF7EE"
                />
                <rect
                  x="4"
                  y="16"
                  width="20"
                  height="16"
                  stroke="#31372B"
                  strokeWidth="1.5"
                  fill="#FAF7EE"
                />
                <rect
                  x="11"
                  y="22"
                  width="6"
                  height="10"
                  stroke="#31372B"
                  strokeWidth="1.2"
                />
              </g>
            </g>
          )}

          {/* Dropping Pin Line Art */}
          <g className="anim-pin-drop">
            {/* Map Pin Silhouette */}
            <path
              d="M 120 70 C 107 70 96 81 96 94 C 96 108 120 126 120 126 C 120 126 144 108 144 94 C 144 81 133 70 120 70 Z"
              stroke="#31372B"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="#FAF7EE"
            />
            {/* Center Core Circle in Pin */}
            <circle cx="120" cy="93" r="8" fill="#F95C4B" />
            {/* Inner Sparkle / Dot */}
            <circle cx="120" cy="93" r="2.5" fill="#FAF7EE" />
          </g>

          {/* Confirmation Checkmark Burst */}
          <g transform="translate(132, 62)" className="anim-check-pop">
            <circle cx="9" cy="9" r="9" fill="#F95C4B" />
            <path
              d="M 5 9 L 8 12 L 13 6"
              stroke="#FAF7EE"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>

      {/* Concise Confirmation Labels */}
      <div className="space-y-1.5 mt-2 max-w-sm">
        <div className="inline-flex items-center gap-1.5 font-editorial text-base font-semibold text-[#31372B]">
          <Check className="w-4 h-4 text-[#F95C4B]" />
          <span>{isStorePin ? 'Store Pin Confirmed' : 'Location Selected'}</span>
        </div>

        {address ? (
          <p className="text-xs text-[#31372B] font-medium line-clamp-2 max-w-xs mx-auto leading-snug">
            {address}
          </p>
        ) : null}

        <p className="text-[11px] font-mono text-[#5C6355] tabular-nums">
          {lat.toFixed(5)}, {lng.toFixed(5)}
        </p>
      </div>
    </div>
  );
};
