import React, { useId } from 'react';

export interface FindoraLogoProps {
  variant?:
    | 'fullWordmark'
    | 'markOnly'
    | 'glassBadge'
    | 'monochrome'
    | 'full'
    | 'icon'
    | 'wordmark';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  inverted?: boolean;
  className?: string;
  showTagline?: boolean;
  textCase?: 'titlecase' | 'uppercase';
  showSparkInBadge?: boolean;
  aiStyle?: 'badge' | 'inline';
}

export const FindoraLogo: React.FC<FindoraLogoProps> = ({
  variant = 'fullWordmark',
  size = 'md',
  inverted = false,
  className = '',
  showTagline = false,
  textCase = 'titlecase',
  showSparkInBadge = false,
  aiStyle = 'badge',
}) => {
  const uid = useId().replace(/:/g, '');

  const sizeMap = {
    xs: {
      icon: 'w-5 h-5',
      title: 'text-[14px] font-bold tracking-tight',
      ai: 'text-[8.5px] px-1.5 py-[2px]',
      inlineAi: 'text-[12px] font-bold',
      spark: 'w-2 h-2',
      tagline: 'text-[8px]',
      gap: 'gap-1.5',
      badgePad: 'px-2 py-1 rounded-xl',
    },
    sm: {
      icon: 'w-6 h-6',
      title: 'text-[16px] sm:text-[17px] font-bold tracking-tight',
      ai: 'text-[9.5px] px-1.5 py-[2px]',
      inlineAi: 'text-[14px] font-bold',
      spark: 'w-2 h-2',
      tagline: 'text-[9px]',
      gap: 'gap-2',
      badgePad: 'px-2.5 py-1 rounded-xl',
    },
    md: {
      icon: 'w-8 h-8 sm:w-8.5 sm:h-8.5',
      title: 'text-[19px] sm:text-[22px] lg:text-[23px] font-bold tracking-[-0.015em]',
      ai: 'text-[10px] sm:text-[10.5px] px-2 py-[2.5px]',
      inlineAi: 'text-[17px] sm:text-[19px] font-bold',
      spark: 'w-2.5 h-2.5',
      tagline: 'text-[9.5px]',
      gap: 'gap-2 sm:gap-2.5',
      badgePad: 'px-3 py-1.5 rounded-2xl',
    },
    lg: {
      icon: 'w-9 h-9 sm:w-10 sm:h-10',
      title: 'text-2xl sm:text-[26px] font-bold tracking-[-0.02em]',
      ai: 'text-[11px] px-2.5 py-0.5',
      inlineAi: 'text-xl sm:text-2xl font-bold',
      spark: 'w-3 h-3',
      tagline: 'text-[10.5px]',
      gap: 'gap-2.5 sm:gap-3',
      badgePad: 'px-3.5 py-2 rounded-2xl',
    },
    xl: {
      icon: 'w-12 h-12',
      title: 'text-2xl sm:text-3xl font-bold tracking-[-0.02em]',
      ai: 'text-xs px-3 py-1',
      inlineAi: 'text-2xl sm:text-3xl font-bold',
      spark: 'w-3 h-3',
      tagline: 'text-xs',
      gap: 'gap-3 sm:gap-3.5',
      badgePad: 'px-4 py-2.5 rounded-2xl',
    },
  };

  const currentSize = sizeMap[size];
  const isMonochrome = variant === 'monochrome';
  const isGlassBadge = variant === 'glassBadge';
  const isMarkOnly = variant === 'markOnly' || variant === 'icon';
  const isWordmarkOnly = variant === 'wordmark';

  const bgGradId = `findora-bg-${uid}`;
  const sheenGradId = `findora-sheen-${uid}`;
  const rimGradId = `findora-rim-${uid}`;

  const useLightFrame = isGlassBadge ? !inverted : inverted;
  const fgInk = useLightFrame ? '#31372B' : '#FAF7EE';
  const coralInk = isMonochrome ? fgInk : '#F95C4B';
  const compassInk = useLightFrame
    ? isMonochrome
      ? 'rgba(49,55,43,0.22)'
      : 'rgba(49,55,43,0.18)'
    : isMonochrome
    ? 'rgba(250,247,238,0.24)'
    : 'rgba(250,247,238,0.2)';
  const tickInk = useLightFrame ? 'rgba(49,55,43,0.42)' : 'rgba(250,247,238,0.42)';

  const emblemSvg = (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${currentSize.icon} shrink-0 transition-transform duration-300 group-hover:scale-[1.04]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgGradId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          {useLightFrame ? (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#FAF7EE" />
              <stop offset="100%" stopColor="#EDE4D0" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#3E4637" />
              <stop offset="55%" stopColor="#31372B" />
              <stop offset="100%" stopColor="#23281F" />
            </>
          )}
        </linearGradient>
        <linearGradient id={sheenGradId} x1="2" y1="2" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={useLightFrame ? '#FFFFFF' : '#FAF7EE'} stopOpacity={useLightFrame ? '0.6' : '0.16'} />
          <stop offset="100%" stopColor="#FAF7EE" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={rimGradId} x1="2" y1="2" x2="62" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={useLightFrame ? '#31372B' : '#FAF7EE'} stopOpacity={useLightFrame ? '0.18' : '0.28'} />
          <stop offset="100%" stopColor={useLightFrame ? '#31372B' : '#FAF7EE'} stopOpacity="0.06" />
        </linearGradient>
      </defs>

      {/* Architectural Luxury Squircle Frame */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill={isMonochrome ? (useLightFrame ? '#FAF7EE' : '#31372B') : `url(#${bgGradId})`}
      />

      {/* Frosted Glass Sheen Layer */}
      {!isMonochrome && (
        <path
          d="M 18 2 H 46 C 48 2 48 2 46 4 L 18 60 H 18 C 9.16 60 2 52.84 2 44 V 18 C 2 9.16 9.16 2 18 2 Z"
          fill={`url(#${sheenGradId})`}
        />
      )}

      {/* Precision Hairline Rim */}
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke={isMonochrome ? compassInk : `url(#${rimGradId})`}
        strokeWidth="1.25"
      />

      {/* Architectural Compass Dial & Cardinal Hairlines */}
      <circle cx="32" cy="32" r="21.5" stroke={compassInk} strokeWidth="1" />
      <path
        d="M 32 7.5 V 11.2 M 56.5 32 H 52.8 M 32 56.5 V 52.8 M 7.5 32 H 11.2"
        stroke={tickInk}
        strokeWidth="1.25"
        strokeLinecap="round"
      />

      {/* Precision Discovery Lens / Aperture Ring */}
      <circle
        cx="30.5"
        cy="30.5"
        r="14.5"
        stroke={fgInk}
        strokeWidth="2.8"
      />

      {/* Geometric Architectural "F" Monogram */}
      <path
        d="M 25.5 39 V 22.5 H 36.2 M 25.5 30.5 H 33.2"
        stroke={fgInk}
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Signature Coral Discovery Pin / Lens Needle */}
      <path
        d="M 40.9 40.9 L 49.2 49.2"
        stroke={coralInk}
        strokeWidth="3.6"
        strokeLinecap="round"
      />

      {/* Coral Optical Aperture Core */}
      <circle cx="36.6" cy="30.5" r="2.3" fill={coralInk} />
    </svg>
  );

  if (isMarkOnly) {
    return (
      <div className={`inline-flex items-center justify-center shrink-0 ${className}`}>
        {emblemSvg}
      </div>
    );
  }

  const brandText = textCase === 'uppercase' ? 'FINDORA' : 'Findora';

  const wordmark = (
    <div className="flex flex-col select-none leading-none">
      <div className="flex items-center">
        <span
          className={`font-editorial ${currentSize.title} ${
            inverted ? 'text-[#FAF7EE]' : 'text-[#31372B]'
          } transition-colors duration-150 inline-block leading-none select-none`}
          style={{
            fontFamily: 'var(--font-editorial)',
            fontFeatureSettings: '"kern" 1, "liga" 1, "calt" 1',
          }}
        >
          {brandText}
        </span>

        {aiStyle === 'inline' ? (
          <span
            className={`ml-1.5 sm:ml-2 font-editorial ${currentSize.inlineAi} uppercase tracking-[0.06em] ${
              isMonochrome
                ? inverted
                  ? 'text-[#FAF7EE]/85'
                  : 'text-[#31372B]/85'
                : inverted
                ? 'text-[#F95C4B]'
                : 'text-[#F95C4B]'
            }`}
            style={{ fontFamily: 'var(--font-editorial)' }}
          >
            AI
          </span>
        ) : (
          <span
            className={`ml-1.5 sm:ml-2 inline-flex items-center gap-1 font-sans font-bold uppercase shrink-0 rounded-full ${
              currentSize.ai
            } ${
              isMonochrome
                ? inverted
                  ? 'bg-[#FAF7EE]/15 text-[#FAF7EE]'
                  : 'bg-[#31372B]/10 text-[#31372B]'
                : 'bg-[#F95C4B] text-[#FAF7EE] shadow-[0_2px_10px_-2px_rgba(249,92,75,0.45)]'
            }`}
            style={{ letterSpacing: '0.14em' }}
          >
            {showSparkInBadge && (
              <svg
                viewBox="0 0 12 12"
                fill="none"
                className={`${currentSize.spark} shrink-0`}
                aria-hidden="true"
              >
                <circle cx="6" cy="6" r="2.5" fill="currentColor" />
              </svg>
            )}
            <span>AI</span>
          </span>
        )}
      </div>

      {showTagline && (
        <span
          className={`font-editorial italic font-medium tracking-[0.14em] uppercase mt-1 opacity-75 ${currentSize.tagline} ${
            inverted ? 'text-[#FAF7EE]' : 'text-[#5C6355]'
          }`}
          style={{ fontFamily: 'var(--font-editorial)' }}
        >
          Luxury Concierge Discovery
        </span>
      )}
    </div>
  );

  if (isWordmarkOnly) {
    return <div className={`inline-flex items-center ${className}`}>{wordmark}</div>;
  }

  if (isGlassBadge) {
    return (
      <div
        className={`inline-flex items-center ${currentSize.gap} ${currentSize.badgePad} ${
          inverted ? 'findora-glass-dark' : 'findora-glass'
        } group ${className}`}
      >
        {emblemSvg}
        {wordmark}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center ${currentSize.gap} group ${className}`}>
      {emblemSvg}
      {wordmark}
    </div>
  );
};

export default FindoraLogo;
