import React from 'react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import {
  Video,
  ArrowRight,
  MapPin,
  CheckCircle2,
  Search,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import MotionAnimation from './MotionAnimation';

interface FindoraLandingHeroProps {
  onReplayIntro?: () => void;
}

const LUXURY_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const FindoraLandingHero: React.FC<FindoraLandingHeroProps> = ({ onReplayIntro }) => {
  const {
    location,
    activeStoresInLocation,
    setActiveView,
    setIsLocationModalOpen,
    globalCurrency,
  } = useApp();

  const handleBrowseCatalog = () => {
    setActiveView('catalog');
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Service-Zone Floating Borderless Glass Ribbon */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: LUXURY_EASE }}
        className="findora-glass rounded-3xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5 text-xs text-[#31372B]"
      >
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-8 h-8 rounded-2xl bg-[#F95C4B]/14 text-[#F95C4B] flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[#31372B]">
              {activeStoresInLocation.length > 0
                ? `${activeStoresInLocation.length} Verified Store${activeStoresInLocation.length > 1 ? 's' : ''} in ${location.city}`
                : `Service Zone: ${location.city}`}
            </span>
            {location.postalCode && (
              <>
                <span className="text-[#31372B]/25">·</span>
                <span className="font-mono text-[11px] text-[#5C6355]">
                  {location.postalCode}
                </span>
              </>
            )}
            <span className="text-[#31372B]/25 hidden sm:inline">·</span>
            <span className="text-[#5C6355] hidden sm:inline">
              Currency: <strong className="text-[#31372B] font-mono">{globalCurrency.displayCurrency}</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-between sm:justify-end pt-1 sm:pt-0">
          <button
            type="button"
            onClick={() => setIsLocationModalOpen(true)}
            className="min-h-[40px] px-3.5 py-2 glass-btn-secondary rounded-2xl flex items-center gap-1.5 transition-all cursor-pointer font-semibold text-xs whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
            aria-label={`Change location (${location.city})`}
            title={`Change location (${location.city})`}
          >
            <MapPin className="w-3.5 h-3.5 text-[#F95C4B]" aria-hidden="true" />
            <span>Change Location</span>
          </button>

          {onReplayIntro && (
            <button
              type="button"
              onClick={onReplayIntro}
              className="inline-flex items-center gap-1.5 min-h-[40px] text-[11px] text-[#5C6355] hover:text-[#31372B] px-3.5 py-2 bg-[#FAF7EE]/38 hover:bg-[#FAF7EE]/65 rounded-2xl cursor-pointer transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              title="Replay intro animation"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Replay Intro</span>
            </button>
          )}
        </div>
      </motion.div>

      {/* Main Luxury Editorial Borderless Liquid Glass Hero Canvas */}
      <motion.section
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.06, ease: LUXURY_EASE }}
        className="relative overflow-hidden findora-glass-elevated p-6 sm:p-10 lg:p-14 rounded-[2rem] text-[#31372B]"
      >
        {/* Subtle Editorial Warm Glow Accents inside Hero */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[#F95C4B]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 w-96 h-96 rounded-full bg-[#E8DEC8]/60 blur-3xl"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8 lg:gap-14">
          <div className="max-w-2xl space-y-6 flex-1 min-w-0">
            {/* Unboxed Editorial Kicker */}
            <div className="inline-flex items-center gap-2 text-[11px] font-mono font-semibold tracking-[0.16em] uppercase text-[#5C6355]">
              <Sparkles className="w-3.5 h-3.5 text-[#F95C4B]" />
              <span>Concierge Local Commerce</span>
              <span aria-hidden="true" className="text-[#31372B]/30">·</span>
              <span>AI Discovery</span>
            </div>

            {/* Editorial Serif Headline */}
            <h1
              className="text-3xl sm:text-4xl lg:text-[3.2rem] font-extrabold tracking-tight text-[#31372B] leading-[1.08] text-balance"
              style={{ fontFamily: 'var(--font-editorial)' }}
            >
              Discover genuine products and trusted craft near you.
            </h1>

            {/* Subtitle */}
            <p className="text-sm sm:text-base text-[#5C6355] leading-relaxed max-w-xl text-balance">
              Explore verified local shelves, specialist professionals, rides, and curated rentals—or scan any video, photo, or voice request to match real stock nearby.
            </p>

            {/* Primary Actions */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={handleBrowseCatalog}
                className="px-7 py-3.5 min-h-[48px] findora-btn-obsidian text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              >
                <Search className="w-4 h-4 text-[#F95C4B]" />
                <span>Explore Shelves</span>
                <ArrowRight className="w-4 h-4 opacity-85" />
              </button>

              <button
                type="button"
                onClick={() => setActiveView('video_ai')}
                className="px-7 py-3.5 min-h-[48px] glass-btn-secondary text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5 transition-all cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F95C4B]"
              >
                <Video className="w-4 h-4 text-[#F95C4B]" />
                <span>Video AI Studio</span>
                <ArrowRight className="w-4 h-4 text-[#5C6355]" />
              </button>
            </div>

            {/* Mobile Animation */}
            <div className="block lg:hidden pt-2 w-full max-w-lg mx-auto">
              <MotionAnimation logoSrc="/findora-logo.svg" className="w-full" />
            </div>

            {/* Editorial Trust Metrics (Separated by whitespace, zero border-t) */}
            <div className="pt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#5C6355]">
              <span className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-[#F95C4B]" />
                <span>Verified Merchant Shelves</span>
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-[#F95C4B]" />
                <span>Multimodal AI Matching</span>
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-[#F95C4B]" />
                <span>Live Delivery Coverage</span>
              </span>
            </div>
          </div>

          {/* Desktop Right Column Hero Stage inside Borderless Frosted Liquid Aura */}
          <div className="hidden lg:flex items-center justify-center shrink-0 self-center w-full lg:w-[440px] xl:w-[490px]">
            <div className="w-full p-5 rounded-[2rem] findora-glass-subtle">
              <MotionAnimation logoSrc="/findora-logo.svg" className="w-full" />
            </div>
          </div>
        </div>
      </motion.section>
    </div>
  );
};

export default FindoraLandingHero;
