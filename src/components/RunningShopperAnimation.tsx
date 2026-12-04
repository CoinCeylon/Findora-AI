import React from 'react';
import { VideoAnalysisJob } from '../types';
import { Clock, X, Sparkles } from 'lucide-react';

interface RunningShopperAnimationProps {
  job: VideoAnalysisJob;
  onCancel?: () => void;
}

export const RunningShopperAnimation: React.FC<RunningShopperAnimationProps> = ({
  job,
  onCancel,
}) => {
  return (
    <div className="findora-glass rounded-2xl p-6 sm:p-9 text-center space-y-6 text-[#31372B]">
      {/* Header Scope & Progress */}
      <div className="max-w-md mx-auto space-y-1.5">
        <div className="text-xs font-medium text-[#C93B2B]">
          Video Analysis · Analyzing
        </div>
        <h3
          className="text-xl sm:text-2xl font-bold text-[#31372B] pt-0.5 tracking-tight font-editorial"
        >
          Detecting Products &amp; Matching Local Shelves
        </h3>
        <p className="text-xs text-[#5C6355] leading-relaxed max-w-sm mx-auto">
          {job.statusMessage || 'Extracting video frames and matching items to local store inventory...'}
        </p>
      </div>

      {/* =========================================================================
          PREMIUM MINIMALIST 2D VECTOR SHOPPING MOTION DESIGN
         ========================================================================= */}
      <div className="glass-surface relative w-full max-w-xl mx-auto h-60 sm:h-68 rounded-2xl overflow-hidden flex items-center justify-center p-4">
        {/* Subtle Grid Field */}
        <div
          className="absolute inset-0 pointer-events-none opacity-15"
          style={{
            backgroundImage:
              'radial-gradient(circle, #31372B 0.75px, transparent 0.75px)',
            backgroundSize: '24px 24px',
          }}
        />

        {/* Embedded 60fps CSS Keyframes */}
        <style>{`
          /* Natural runner vertical rhythm and torso forward inclination */
          @keyframes runnerSuspension {
            0%, 100% { transform: translateY(0px) rotate(0deg); }
            50% { transform: translateY(-3px) rotate(0.4deg); }
          }

          /* Subtle cart rolling vibration synced with runner pace */
          @keyframes cartMomentum {
            0%, 100% { transform: translateY(0px) rotate(0deg); }
            50% { transform: translateY(-1.5px) rotate(-0.3deg); }
          }

          /* Anatomical running gait cycle for foreground leg */
          @keyframes runGaitFront {
            0% { transform: rotate(-24deg); }
            20% { transform: rotate(14deg); }
            45% { transform: rotate(32deg); }
            70% { transform: rotate(-6deg); }
            100% { transform: rotate(-24deg); }
          }

          /* Anatomical running gait cycle for background leg (180 deg phase offset) */
          @keyframes runGaitBack {
            0% { transform: rotate(32deg); }
            20% { transform: rotate(-6deg); }
            45% { transform: rotate(-24deg); }
            70% { transform: rotate(14deg); }
            100% { transform: rotate(32deg); }
          }

          /* Rolling caster wheels */
          @keyframes wheelRollLinear {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }

          /* Moving ground track line */
          @keyframes groundTrack {
            0% { stroke-dashoffset: 0; }
            100% { stroke-dashoffset: 32; }
          }

          /* Restrained, soft dust particle dissipation */
          @keyframes dustDriftA {
            0% { transform: translate(0, 0) scale(0.6); opacity: 0.7; }
            50% { transform: translate(-14px, -4px) scale(0.9); opacity: 0.4; }
            100% { transform: translate(-28px, -8px) scale(0.2); opacity: 0; }
          }
          @keyframes dustDriftB {
            0% { transform: translate(0, 0) scale(0.5); opacity: 0.6; }
            50% { transform: translate(-12px, -3px) scale(0.8); opacity: 0.35; }
            100% { transform: translate(-24px, -6px) scale(0.15); opacity: 0; }
          }

          .motion-runner {
            animation: runnerSuspension 0.42s cubic-bezier(0.4, 0, 0.2, 1) infinite;
            transform-origin: 190px 145px;
          }
          .motion-cart {
            animation: cartMomentum 0.42s cubic-bezier(0.4, 0, 0.2, 1) infinite;
            transform-origin: 330px 195px;
          }
          .motion-leg-front {
            animation: runGaitFront 0.84s cubic-bezier(0.35, 0, 0.65, 1) infinite;
            transform-origin: 190px 145px;
          }
          .motion-leg-back {
            animation: runGaitBack 0.84s cubic-bezier(0.35, 0, 0.65, 1) infinite;
            transform-origin: 190px 145px;
          }
          .motion-wheel {
            animation: wheelRollLinear 0.48s linear infinite;
            transform-box: fill-box;
            transform-origin: center;
          }
          .motion-track {
            animation: groundTrack 0.42s linear infinite;
          }
          .motion-dust-a {
            animation: dustDriftA 0.65s cubic-bezier(0.2, 0, 0.3, 1) infinite;
          }
          .motion-dust-b {
            animation: dustDriftB 0.65s cubic-bezier(0.2, 0, 0.3, 1) 0.32s infinite;
          }

          @media (prefers-reduced-motion: reduce) {
            .motion-runner,
            .motion-cart,
            .motion-leg-front,
            .motion-leg-back,
            .motion-wheel,
            .motion-track,
            .motion-dust-a,
            .motion-dust-b {
              animation: none !important;
              transform: none !important;
            }
          }
        `}</style>

        <svg
          viewBox="0 0 520 230"
          className="w-full h-full max-w-lg select-none"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="Illustration of a young shopper pushing a grocery cart while running"
        >
          {/* Subtle Speed Accent Mark in Air */}
          <line
            x1="45"
            y1="72"
            x2="95"
            y2="72"
            stroke="#31372B"
            strokeWidth="1.2"
            strokeDasharray="14 10"
            opacity="0.25"
          />
          <line
            x1="435"
            y1="64"
            x2="480"
            y2="64"
            stroke="#31372B"
            strokeWidth="1.2"
            strokeDasharray="12 8"
            opacity="0.25"
          />

          {/* Minimalist Solid Ground Baseline */}
          <line
            x1="25"
            y1="202"
            x2="495"
            y2="202"
            stroke="#31372B"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Moving Dotted Ground Accent */}
          <line
            x1="25"
            y1="202"
            x2="495"
            y2="202"
            stroke="#31372B"
            strokeWidth="2"
            strokeDasharray="8 12"
            strokeLinecap="round"
            className="motion-track"
          />

          {/* =========================================================================
              1. SHOPPING CART (Minimalist wireframe structure with grocery outlines)
             ========================================================================= */}
          <g className="motion-cart">
            {/* Cart Wire Basket Outline */}
            <path
              d="M 268 84 L 388 84 L 368 154 L 282 154 Z"
              stroke="#31372B"
              strokeWidth="2.2"
              strokeLinejoin="round"
              fill="#FAF7EE"
            />

            {/* Vertical Wire Ribs (Clean hairline strokes) */}
            <line x1="292" y1="84" x2="298" y2="154" stroke="#31372B" strokeWidth="1" opacity="0.6" />
            <line x1="316" y1="84" x2="318" y2="154" stroke="#31372B" strokeWidth="1" opacity="0.6" />
            <line x1="340" y1="84" x2="338" y2="154" stroke="#31372B" strokeWidth="1" opacity="0.6" />
            <line x1="364" y1="84" x2="358" y2="154" stroke="#31372B" strokeWidth="1" opacity="0.6" />

            {/* Horizontal Wire Ribs */}
            <line x1="274" y1="107" x2="382" y2="107" stroke="#31372B" strokeWidth="1" opacity="0.6" />
            <line x1="278" y1="130" x2="374" y2="130" stroke="#31372B" strokeWidth="1" opacity="0.6" />

            {/* Cart Handle Bar (Angled backwards to meet shopper hands) */}
            <path
              d="M 268 88 L 246 98 L 232 102"
              stroke="#31372B"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Ergonomic Handle Grip */}
            <rect
              x="230"
              y="99"
              width="5"
              height="12"
              rx="1.5"
              fill="#31372B"
              transform="rotate(16 230 99)"
            />

            {/* Lower Chassis Base Frame */}
            <path
              d="M 284 154 L 290 190 L 366 190 L 365 154"
              stroke="#31372B"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line x1="290" y1="190" x2="274" y2="190" stroke="#31372B" strokeWidth="2.2" strokeLinecap="round" />

            {/* Rear Wheel Caster Assembly */}
            <g transform="translate(286, 194)">
              <circle cx="0" cy="0" r="7.5" stroke="#31372B" strokeWidth="2.2" fill="#FAF7EE" />
              <circle cx="0" cy="0" r="2.2" fill="#31372B" />
              <g className="motion-wheel">
                <line x1="-6.5" y1="0" x2="6.5" y2="0" stroke="#31372B" strokeWidth="1" />
                <line x1="0" y1="-6.5" x2="0" y2="6.5" stroke="#31372B" strokeWidth="1" />
              </g>
            </g>

            {/* Front Wheel Caster Assembly */}
            <g transform="translate(368, 194)">
              <circle cx="0" cy="0" r="7.5" stroke="#31372B" strokeWidth="2.2" fill="#FAF7EE" />
              <circle cx="0" cy="0" r="2.2" fill="#31372B" />
              <g className="motion-wheel">
                <line x1="-6.5" y1="0" x2="6.5" y2="0" stroke="#31372B" strokeWidth="1" />
                <line x1="0" y1="-6.5" x2="0" y2="6.5" stroke="#31372B" strokeWidth="1" />
              </g>
            </g>

            {/* =========================================================================
                CAREFULLY DRAWN OUTLINE GROCERIES (Bread, Bottles, Boxes, Produce)
               ========================================================================= */}
            {/* 1. French Baguette Loaf peeking out diagonally */}
            <g transform="translate(284, 46) rotate(-20)">
              <path
                d="M 0 0 C 3 -5 10 -5 14 0 L 19 50 C 19 56 12 56 8 52 Z"
                stroke="#31372B"
                strokeWidth="1.8"
                strokeLinecap="round"
                fill="#FAF7EE"
              />
              <line x1="3" y1="12" x2="12" y2="10" stroke="#31372B" strokeWidth="1.2" />
              <line x1="4" y1="23" x2="13" y2="21" stroke="#31372B" strokeWidth="1.2" />
              <line x1="5" y1="34" x2="14" y2="32" stroke="#31372B" strokeWidth="1.2" />
            </g>

            {/* 2. Glass Olive Oil / Milk Bottle */}
            <g transform="translate(318, 46)">
              {/* Cap */}
              <rect x="6" y="0" width="7" height="3.5" rx="0.5" stroke="#31372B" strokeWidth="1.6" fill="#FAF7EE" />
              {/* Neck & Body */}
              <path
                d="M 8 3.5 L 8 10 L 2 17 L 2 42 L 17 42 L 17 17 L 11 10 L 11 3.5 Z"
                stroke="#31372B"
                strokeWidth="1.8"
                fill="#FAF7EE"
              />
              {/* Label */}
              <line x1="5" y1="24" x2="14" y2="24" stroke="#31372B" strokeWidth="1" />
              <line x1="5" y1="30" x2="14" y2="30" stroke="#31372B" strokeWidth="1" />
            </g>

            {/* 3. Rectangular Ingredient / Pantry Carton */}
            <g transform="translate(344, 58) rotate(7)">
              <rect x="0" y="0" width="20" height="32" rx="1" stroke="#31372B" strokeWidth="1.8" fill="#FAF7EE" />
              <line x1="3" y1="7" x2="17" y2="7" stroke="#31372B" strokeWidth="1.2" />
              <circle cx="10" cy="18" r="3.5" stroke="#31372B" strokeWidth="1" fill="none" />
            </g>

            {/* 4. Fresh Apple / Produce with Leaf */}
            <g transform="translate(304, 68)">
              <circle cx="8" cy="8" r="7.5" stroke="#31372B" strokeWidth="1.8" fill="#FAF7EE" />
              <path d="M 8 0.5 C 8 -2 10 -3.5 12 -3.5" stroke="#31372B" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M 10 -1.5 C 13 -2.5 14 0 12 1 Z" stroke="#31372B" strokeWidth="1" fill="#31372B" />
            </g>

            {/* 5. Food Canister / Tin */}
            <g transform="translate(332, 72)">
              <rect x="0" y="0" width="13" height="14" rx="1" stroke="#31372B" strokeWidth="1.6" fill="#FAF7EE" />
              <line x1="0" y1="3.5" x2="13" y2="3.5" stroke="#31372B" strokeWidth="1" />
              <line x1="0" y1="10.5" x2="13" y2="10.5" stroke="#31372B" strokeWidth="1" />
            </g>
          </g>

          {/* =========================================================================
              2. STYLISH YOUNG SHOPPER RUNNER (Cap, T-shirt, Shorts, Sneakers)
             ========================================================================= */}
          <g>
            {/* Background Leg (Behind Torso) with Phase-Offset Running Gait */}
            <g className="motion-leg-back">
              {/* Upper Thigh */}
              <path
                d="M 190 142 L 172 170"
                stroke="#31372B"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              {/* Lower Calf / Shin */}
              <path
                d="M 172 170 L 158 198"
                stroke="#31372B"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              {/* Sneaker */}
              <path
                d="M 158 198 L 144 200 C 142 200 141 197 143 196 L 155 194 Z"
                stroke="#31372B"
                strokeWidth="2"
                fill="#FAF7EE"
              />
              <line x1="144" y1="200" x2="157" y2="199" stroke="#31372B" strokeWidth="1.8" />
            </g>

            {/* Shopper Upper Body & Running Posture */}
            <g className="motion-runner">
              {/* Head & Cap Lockup */}
              <g transform="translate(174, 58)">
                {/* Clean Face Contour */}
                <circle cx="15" cy="17" r="12.5" stroke="#31372B" strokeWidth="2" fill="#FAF7EE" />
                {/* Ear */}
                <path d="M 10 16 C 9 17 9 19 11 20" stroke="#31372B" strokeWidth="1.4" strokeLinecap="round" />
                {/* Focused Eye Profile */}
                <circle cx="20" cy="15.5" r="1.4" fill="#31372B" />
                {/* Subtle Smile */}
                <path d="M 20 21 C 22 22 24 20 25 19.5" stroke="#31372B" strokeWidth="1.4" strokeLinecap="round" />

                {/* Modern Athletic Five-Panel Runner Cap (Crown & Backwards Visor) */}
                <path
                  d="M 3 14 C 3 6.5 11 3.5 20 5.5 C 26 7 28 13 28 16 L 2 16 Z"
                  stroke="#31372B"
                  strokeWidth="2"
                  fill="#31372B"
                />
                {/* Low-profile Visor Brim */}
                <path
                  d="M 3 15 L -5 18 C -7 19 -7 21 -4 21 L 3 18 Z"
                  stroke="#31372B"
                  strokeWidth="1.6"
                  fill="#31372B"
                />
                {/* Subtle Hair Accent */}
                <path d="M 26 16 C 27 18 26 20 25 21" stroke="#31372B" strokeWidth="1.4" strokeLinecap="round" />
              </g>

              {/* Neck */}
              <line x1="189" y1="87" x2="189" y2="94" stroke="#31372B" strokeWidth="2.8" strokeLinecap="round" />

              {/* T-Shirt Torso with Forward Lean */}
              <path
                d="M 182 94 L 205 98 L 198 136 L 178 132 Z"
                stroke="#31372B"
                strokeWidth="2.2"
                strokeLinejoin="round"
                fill="#FAF7EE"
              />
              {/* Crew Neckline */}
              <path d="M 186 95 C 191 98 196 97 199 95" stroke="#31372B" strokeWidth="1.6" fill="none" />

              {/* Tailored Athletic Shorts */}
              <path
                d="M 178 132 L 198 136 L 202 150 L 191 152 L 188 143 L 184 150 L 174 146 Z"
                stroke="#31372B"
                strokeWidth="2.2"
                strokeLinejoin="round"
                fill="#31372B"
              />

              {/* Pushing Arm (Gripping cart handle) */}
              <g>
                {/* T-Shirt Sleeve */}
                <path
                  d="M 200 97 L 213 103 L 208 113 L 197 107 Z"
                  stroke="#31372B"
                  strokeWidth="1.8"
                  fill="#FAF7EE"
                />
                {/* Arm Reaching Forward */}
                <path
                  d="M 209 107 L 224 110 L 240 104"
                  stroke="#31372B"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Hand Gripping Handle */}
                <circle cx="240" cy="103" r="3.2" stroke="#31372B" strokeWidth="1.8" fill="#FAF7EE" />
              </g>
            </g>

            {/* Foreground Leg with Stride & Push-Off Gait */}
            <g className="motion-leg-front">
              {/* Upper Thigh */}
              <path
                d="M 190 142 L 208 168"
                stroke="#31372B"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              {/* Lower Calf / Forward Knee */}
              <path
                d="M 208 168 L 216 196"
                stroke="#31372B"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              {/* Sneaker */}
              <path
                d="M 216 196 L 230 198 C 233 198 233 201 231 202 L 214 202 Z"
                stroke="#31372B"
                strokeWidth="2"
                fill="#FAF7EE"
              />
              <line x1="214" y1="202" x2="231" y2="202" stroke="#31372B" strokeWidth="1.8" />
            </g>

            {/* Restrained Dust / Speed Particles near Ground */}
            <g transform="translate(148, 198)">
              <circle cx="0" cy="0" r="3" stroke="#31372B" strokeWidth="1.4" fill="#FAF7EE" className="motion-dust-a" />
              <circle cx="-5" cy="-3" r="2" stroke="#31372B" strokeWidth="1.2" fill="#FAF7EE" className="motion-dust-b" />
            </g>
          </g>
        </svg>
      </div>

      {/* Progress & Cancel Action */}
      <div className="max-w-md mx-auto space-y-3 pt-1">
        <div className="flex items-center justify-between text-xs font-mono text-[#5C6355]">
          <span className="flex items-center gap-1.5 font-sans font-semibold text-[#31372B]">
            <Clock className="w-3.5 h-3.5 text-[#C93B2B]" />
            <span>Video Analysis Progress</span>
          </span>
          <span className="font-bold tabular-nums text-[#31372B]">{job.progressPercentage || 25}%</span>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-[#E8DEC8]/55 rounded-full h-2 overflow-hidden shadow-[inset_0_1px_2px_rgba(49,55,43,0.12)]">
          <div
            className="bg-[#F95C4B] h-full transition-all duration-300 rounded-full"
            style={{ width: `${job.progressPercentage || 25}%` }}
          />
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-[#5C6355] font-mono tabular-nums">
            Job ID: <strong className="text-[#31372B]">#{job.id}</strong>
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="glass-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5 text-[#5C6355]" />
              <span>Cancel Analysis</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
