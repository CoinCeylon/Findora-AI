import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';

const NAME_LETTERS = ['F', 'i', 'n', 'd', 'o', 'r', 'a'];

interface FindoraIntroRevealProps {
  onComplete: () => void;
  forcePlay?: boolean;
}

export const FindoraIntroReveal: React.FC<FindoraIntroRevealProps> = ({
  onComplete,
  forcePlay = false,
}) => {
  // Animation sub-stages:
  // 1. 'marketplace' (0ms - 1100ms): Hand-drawn pin, shop, bag, parcel, fresh item on delivery path
  // 2. 'flow_converge' (1100ms - 1500ms): Marketplace elements glide and flow into logo positions
  // 3. 'logo_forming' (1500ms - 2200ms): Progressive path drawing of SVG squircle base, pin/lens, handle, spark, aperture
  // 4. 'name_reveal' (2200ms - 2850ms): Coordinated letter-by-letter draw-on of "Findora AI" directly beneath formed logo
  // 5. 'logo_hold' (2850ms - 3650ms): Fully settled lockup of logo mark and app name held with optical gleam
  // 6. 'fading_out' (3650ms - 4050ms): Smooth transition into landing page
  const [stage, setStage] = useState<
    'marketplace' | 'flow_converge' | 'logo_forming' | 'name_reveal' | 'logo_hold' | 'fading_out' | 'done'
  >('marketplace');
  const [skipped, setSkipped] = useState(false);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
      mediaQuery.addEventListener?.('change', listener);
      return () => mediaQuery.removeEventListener?.('change', listener);
    }
  }, []);

  const handleFinish = useCallback(() => {
    try {
      sessionStorage.setItem('findora_intro_seen_v2', 'true');
    } catch {
      // storage disabled or sandboxed
    }
    setStage('fading_out');
    setTimeout(() => {
      setStage('done');
      onComplete();
    }, 400);
  }, [onComplete]);

  useEffect(() => {
    if (!forcePlay) {
      try {
        const hasSeen = sessionStorage.getItem('findora_intro_seen_v2');
        if (hasSeen === 'true') {
          onComplete();
          return;
        }
      } catch {
        // storage disabled
      }
    }

    // If reduced motion is requested, show completed logo and name immediately
    if (prefersReducedMotion) {
      setStage('logo_hold');
      const tReduced = setTimeout(() => {
        handleFinish();
      }, 1500);
      return () => clearTimeout(tReduced);
    }

    // Sequence Choreography
    const t1 = setTimeout(() => {
      setStage('flow_converge');
    }, 1100);

    const t2 = setTimeout(() => {
      setStage('logo_forming');
    }, 1500);

    const t3 = setTimeout(() => {
      setStage('name_reveal');
    }, 2200);

    const t4 = setTimeout(() => {
      setStage('logo_hold');
    }, 2850);

    const t5 = setTimeout(() => {
      handleFinish();
    }, 3650);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        handleFinish();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearTimeout(t5);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [forcePlay, handleFinish, onComplete, prefersReducedMotion]);

  if (stage === 'done' || skipped) return null;

  const isForming = stage === 'logo_forming' || stage === 'name_reveal' || stage === 'logo_hold' || stage === 'fading_out' || prefersReducedMotion;
  const isNameRevealed = stage === 'name_reveal' || stage === 'logo_hold' || stage === 'fading_out' || prefersReducedMotion;
  const isHeld = stage === 'logo_hold' || stage === 'fading_out' || prefersReducedMotion;

  return (
    <AnimatePresence>
      <motion.div
        key="findora-animated-logo-formation"
        initial={{ opacity: 1 }}
        animate={{ opacity: stage === 'fading_out' ? 0 : 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer"
        style={{
          background: 'radial-gradient(circle at 50% 48%, #FAF7EE 0%, #F6F4F1 65%, #E8DEC8 100%)',
        }}
        onClick={handleFinish}
        role="dialog"
        aria-label="Findora AI animated logo formation"
      >
        {/* Subtle Ambient Vignette & Dot Grid */}
        <div
          className="absolute inset-0 pointer-events-none opacity-15"
          style={{
            backgroundImage:
              'radial-gradient(circle, #31372B 0.75px, transparent 0.75px)',
            backgroundSize: '28px 28px',
          }}
        />

        {/* Top Floating Skip Action */}
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSkipped(true);
              handleFinish();
            }}
            className="glass-btn-secondary flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            aria-label="Skip animation and enter website"
          >
            <span>Skip Intro</span>
            <span className="text-[10px] font-mono text-[#5C6355] ml-0.5 hidden sm:inline">[Esc]</span>
            <X className="w-3.5 h-3.5 text-[#5C6355] ml-0.5" />
          </button>
        </div>

        {/* Central Kinetic Stage */}
        <div className="relative w-full max-w-2xl h-[400px] sm:h-[460px] flex items-center justify-center px-4">
          {/* =========================================================================
              PHASE 1 & 2: MARKETPLACE LINE ART FLOWING INTO LOGO FORMATION
             ========================================================================= */}
          <svg
            viewBox="0 0 600 400"
            className="w-full h-full max-w-xl max-h-[400px] overflow-visible absolute inset-0 m-auto pointer-events-none"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Delivery Route Trajectory that curves towards center squircle */}
            <motion.path
              d={
                stage === 'marketplace'
                  ? 'M 50 250 C 130 180, 180 300, 290 230 C 370 170, 430 260, 550 190'
                  : 'M 180 200 C 230 180, 260 200, 300 200 C 340 200, 370 210, 420 200'
              }
              stroke="#31372B"
              strokeWidth="2.2"
              strokeDasharray="6 6"
              strokeLinecap="round"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{
                pathLength: stage === 'marketplace' ? 0.95 : 1,
                opacity: isForming ? 0 : 0.75,
              }}
              transition={{ duration: 1.0, ease: 'easeInOut' }}
            />

            {/* Element 1: Location Pin */}
            <motion.g
              initial={{ scale: 0, y: -25, opacity: 0 }}
              animate={{
                scale: stage === 'marketplace' ? 1 : 0.6,
                x: stage === 'marketplace' ? 0 : 190,
                y: stage === 'marketplace' ? 0 : -35,
                opacity: isForming ? 0 : 1,
              }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
            >
              <circle
                cx="110"
                cy="235"
                r="18"
                stroke="#31372B"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
              <path
                d="M 110 200 C 103 200 97 206 97 213 C 97 222 110 234 110 234 C 110 234 123 222 123 213 C 123 206 117 200 110 200 Z"
                stroke="#31372B"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="#FAF7EE"
              />
              <circle cx="110" cy="212" r="3" fill="#F95C4B" />
            </motion.g>

            {/* Element 2: Local Shop */}
            <motion.g
              initial={{ scale: 0, y: 15, opacity: 0 }}
              animate={{
                scale: stage === 'marketplace' ? 1 : 0.4,
                x: stage === 'marketplace' ? 0 : 100,
                y: stage === 'marketplace' ? 0 : 20,
                opacity: isForming ? 0 : 1,
              }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
            >
              <path
                d="M 175 140 L 225 140 L 221 154 L 179 154 Z"
                stroke="#31372B"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="#FAF7EE"
              />
              <path d="M 191 140 L 189 154 M 203 140 L 201 154 M 215 140 L 213 154" stroke="#31372B" strokeWidth="1.5" />
              <rect x="180" y="154" width="40" height="34" stroke="#31372B" strokeWidth="2" fill="#FAF7EE" />
              <rect x="194" y="165" width="12" height="23" stroke="#31372B" strokeWidth="1.8" fill="none" />
              <rect x="183" y="162" width="8" height="12" stroke="#31372B" strokeWidth="1.5" fill="none" />
            </motion.g>

            {/* Element 3: Shopping Bag */}
            <motion.g
              initial={{ scale: 0, y: 20, opacity: 0 }}
              animate={{
                scale: stage === 'marketplace' ? 1 : 0.4,
                y: stage === 'marketplace' ? 0 : -75,
                opacity: isForming ? 0 : 1,
              }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.4 }}
            >
              <rect x="282" y="275" width="28" height="34" rx="2" stroke="#31372B" strokeWidth="2.2" fill="#FAF7EE" />
              <path
                d="M 290 275 C 290 266 302 266 302 275"
                stroke="#31372B"
                strokeWidth="2"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M 296 288 C 296 291 298 292 300 292 C 298 292 296 293 296 296 C 296 293 294 292 292 292 C 294 292 296 291 296 288 Z"
                fill="#F95C4B"
              />
            </motion.g>

            {/* Element 4: Product Box */}
            <motion.g
              initial={{ scale: 0, x: 25, opacity: 0 }}
              animate={{
                scale: stage === 'marketplace' ? 1 : 0.4,
                x: stage === 'marketplace' ? 0 : -100,
                y: stage === 'marketplace' ? 0 : 35,
                opacity: isForming ? 0 : 1,
              }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.55 }}
            >
              <polygon
                points="390,145 415,130 440,145 415,160"
                stroke="#31372B"
                strokeWidth="2"
                strokeLinejoin="round"
                fill="#FAF7EE"
              />
              <polygon
                points="390,145 415,160 415,188 390,173"
                stroke="#31372B"
                strokeWidth="2"
                strokeLinejoin="round"
                fill="#FAF7EE"
              />
              <polygon
                points="440,145 415,160 415,188 440,173"
                stroke="#31372B"
                strokeWidth="2"
                strokeLinejoin="round"
                fill="#FAF7EE"
              />
            </motion.g>

            {/* Element 5: Fresh Item */}
            <motion.g
              initial={{ scale: 0, y: 15, opacity: 0 }}
              animate={{
                scale: stage === 'marketplace' ? 1 : 0.4,
                x: stage === 'marketplace' ? 0 : -180,
                y: stage === 'marketplace' ? 0 : -35,
                opacity: isForming ? 0 : 1,
              }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.7 }}
            >
              <path
                d="M 485 220 C 475 220 467 228 467 240 C 467 252 478 262 485 262 C 492 262 503 252 503 240 C 503 228 495 220 485 220 Z"
                stroke="#31372B"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="#FAF7EE"
              />
              <path d="M 485 220 C 485 214 489 210 491 208" stroke="#31372B" strokeWidth="1.8" strokeLinecap="round" />
              <path d="M 489 212 C 495 210 498 214 496 217 C 492 218 489 216 489 212 Z" fill="#F95C4B" />
            </motion.g>
          </svg>

          {/* =========================================================================
              PHASE 3: PROGRESSIVE ASSEMBLY & FORMATION OF LUXURY FINDORA AI LOGO
              1. Obsidian glass squircle traces & fills with #31372B
              2. Architectural compass ring & cardinal hairlines draw in
              3. Precision Discovery Lens & geometric "F" monogram trace in #FAF7EE
              4. Signature Coral compass needle & aperture core ignite in #F95C4B
             ========================================================================= */}
          <div className="relative z-20 flex flex-col items-center justify-center">
            <motion.div
              animate={{
                y: isNameRevealed ? (prefersReducedMotion ? -4 : -8) : 0,
                scale: isHeld ? 1 : isForming ? 1.02 : 0.96,
              }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.6,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="relative w-32 h-32 sm:w-36 sm:h-36 mb-3 sm:mb-4 flex items-center justify-center"
            >
              {/* Radial Focal Bloom */}
              <motion.div
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{
                  opacity: isForming ? 0.75 : 0,
                  scale: isForming ? 1.18 : 0.5,
                }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full pointer-events-none"
                style={{
                  background: 'radial-gradient(circle, rgba(250, 247, 238, 0.95) 0%, rgba(249, 92, 75, 0.14) 70%, transparent 100%)',
                  filter: 'blur(16px)',
                }}
              />

              {/* Progressive SVG Component Assembly (64x64 viewBox matching FindoraLogo) */}
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 64 64"
                fill="none"
                className="w-full h-full overflow-visible drop-shadow-xl"
              >
                <defs>
                  <linearGradient id="intro-bg-grad" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#3E4637" />
                    <stop offset="55%" stopColor="#31372B" />
                    <stop offset="100%" stopColor="#23281F" />
                  </linearGradient>
                  <linearGradient id="intro-sheen-grad" x1="2" y1="2" x2="46" y2="48" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FAF7EE" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#FAF7EE" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {/* 1. Luxury Obsidian Squircle Base */}
                <motion.rect
                  x="2"
                  y="2"
                  width="60"
                  height="60"
                  rx="16"
                  initial={{
                    pathLength: 0,
                    strokeDasharray: '240',
                    strokeDashoffset: 240,
                    fill: 'rgba(49, 55, 43, 0)',
                    stroke: '#31372B',
                    strokeWidth: 1.5,
                    scale: 0.86,
                  }}
                  animate={{
                    pathLength: isForming ? 1 : 0,
                    strokeDashoffset: isForming ? 0 : 240,
                    fill: isForming ? 'url(#intro-bg-grad)' : 'rgba(49, 55, 43, 0)',
                    stroke: isForming ? 'rgba(250, 247, 238, 0.24)' : '#31372B',
                    strokeWidth: 1.25,
                    scale: isForming ? 1 : 0.86,
                  }}
                  transition={{
                    strokeDashoffset: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
                    fill: { duration: 0.45, delay: 0.25, ease: 'easeInOut' },
                    scale: { duration: 0.65, ease: [0.16, 1, 0.3, 1] },
                  }}
                  style={{ transformOrigin: '32px 32px' }}
                />

                {/* Glass Diagonal Sheen */}
                <motion.path
                  d="M 18 2 H 46 L 18 60 H 18 C 9.16 60 2 52.84 2 44 V 18 C 2 9.16 9.16 2 18 2 Z"
                  fill="url(#intro-sheen-grad)"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: isForming ? 1 : 0 }}
                  transition={{ duration: 0.5, delay: 0.35 }}
                />

                {/* 2. Architectural Compass Dial & Cardinal Ticks */}
                <motion.circle
                  cx="32"
                  cy="32"
                  r="21.5"
                  stroke="rgba(250, 247, 238, 0.22)"
                  strokeWidth="1"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{
                    pathLength: isForming ? 1 : 0,
                    opacity: isForming ? 1 : 0,
                  }}
                  transition={{ duration: 0.65, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
                />
                <motion.path
                  d="M 32 7.5 V 11.2 M 56.5 32 H 52.8 M 32 56.5 V 52.8 M 7.5 32 H 11.2"
                  stroke="rgba(250, 247, 238, 0.42)"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: isForming ? 1 : 0 }}
                  transition={{ duration: 0.4, delay: 0.35 }}
                />

                {/* 3. Precision Discovery Lens Ring */}
                <motion.circle
                  cx="30.5"
                  cy="30.5"
                  r="14.5"
                  stroke="#FAF7EE"
                  strokeWidth="2.8"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{
                    pathLength: isForming ? 1 : 0,
                    opacity: isForming ? 1 : 0,
                  }}
                  transition={{ duration: 0.7, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
                />

                {/* 4. Geometric Architectural "F" Monogram */}
                <motion.path
                  d="M 25.5 39 V 22.5 H 36.2 M 25.5 30.5 H 33.2"
                  stroke="#FAF7EE"
                  strokeWidth="3.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{
                    pathLength: isForming ? 1 : 0,
                    opacity: isForming ? 1 : 0,
                  }}
                  transition={{ duration: 0.6, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
                />

                {/* 5. Signature Coral Discovery Pin / Lens Needle */}
                <motion.path
                  d="M 40.9 40.9 L 49.2 49.2"
                  stroke="#F95C4B"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{
                    pathLength: isForming ? 1 : 0,
                    opacity: isForming ? 1 : 0,
                  }}
                  transition={{ duration: 0.45, delay: 0.6, ease: [0.16, 1, 0.3, 1] }}
                />

                {/* 6. Coral Optical Aperture Core */}
                <motion.circle
                  cx="36.6"
                  cy="30.5"
                  r="2.3"
                  fill="#F95C4B"
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{
                    scale: isForming ? 1 : 0,
                    opacity: isForming ? 1 : 0,
                  }}
                  transition={{ duration: 0.35, delay: 0.75, ease: 'backOut' }}
                  style={{ transformOrigin: '36.6px 30.5px' }}
                />
              </svg>

              {/* Optical Lens Sheen Gleam Sweep Across Formed Mark */}
              {isHeld && (
                <motion.div
                  initial={{ x: -120, opacity: 0 }}
                  animate={{ x: 120, opacity: [0, 0.85, 0] }}
                  transition={{ duration: 0.75, ease: 'easeInOut' }}
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent skew-x-12 pointer-events-none rounded-3xl"
                />
              )}
            </motion.div>

            {/* Coordinated Formed Wordmark: Findora AI Animated Name Reveal */}
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
              animate={isNameRevealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center justify-center text-center select-none"
            >
              <div className="flex items-center justify-center gap-2.5 sm:gap-3">
                <h1
                  className="text-3xl sm:text-4xl md:text-[42px] font-extrabold tracking-tight text-[#31372B] font-editorial flex items-center leading-none"
                  style={{ fontFamily: 'var(--font-editorial, "Playfair Display", Georgia, serif)' }}
                >
                  <span className="inline-flex overflow-hidden py-1">
                    {NAME_LETTERS.map((char, index) => (
                      <motion.span
                        key={index}
                        initial={
                          prefersReducedMotion
                            ? { y: '0%', opacity: 1, filter: 'blur(0px)' }
                            : { y: '115%', opacity: 0, filter: 'blur(4px)' }
                        }
                        animate={
                          isNameRevealed
                            ? { y: '0%', opacity: 1, filter: 'blur(0px)' }
                            : { y: '115%', opacity: 0, filter: 'blur(4px)' }
                        }
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.44,
                          delay: prefersReducedMotion ? 0 : index * 0.045,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="inline-block"
                      >
                        {char}
                      </motion.span>
                    ))}
                  </span>
                </h1>

                <motion.span
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1, scale: 1, x: 0 }
                      : { opacity: 0, scale: 0.85, x: -6 }
                  }
                  animate={
                    isNameRevealed
                      ? { opacity: 1, scale: 1, x: 0 }
                      : { opacity: 0, scale: 0.85, x: -6 }
                  }
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.4,
                    delay: prefersReducedMotion ? 0 : 0.34,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="px-3 py-1 rounded-full bg-[#F95C4B] text-[#FAF7EE] text-sm sm:text-base font-sans font-bold uppercase tracking-[0.14em] shadow-[0_4px_14px_-2px_rgba(249,92,75,0.45)]"
                >
                  AI
                </motion.span>
              </div>

              {/* Refined subtle underline settle that anchors the brand lockup */}
              <motion.div
                initial={prefersReducedMotion ? { scaleX: 1, opacity: 0.4 } : { scaleX: 0, opacity: 0 }}
                animate={isHeld ? { scaleX: 1, opacity: 0.4 } : { scaleX: 0, opacity: 0 }}
                transition={{ duration: 0.5, delay: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="w-16 h-0.5 bg-[#F95C4B] mt-2.5 rounded-full"
                style={{ transformOrigin: 'center' }}
              />
            </motion.div>
          </div>
        </div>

        {/* Bottom Tap Hint */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.85 }}
          transition={{ delay: 0.8 }}
          className="absolute bottom-5 sm:bottom-8 text-center text-xs text-[#5C6355]"
        >
          <span>Click anywhere to explore the marketplace</span>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
