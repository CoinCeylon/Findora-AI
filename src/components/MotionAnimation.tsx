import React, { memo, useEffect, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useTransform,
} from "framer-motion";

/* ───────────────────────── Design tokens ───────────────────────── */
/* Findora Brand Theme Colors */
const COLOR_PAPER = "#FAF7EE";
const COLOR_STONE = "#E8DEC8";
const COLOR_CORAL = "#F95C4B";
const COLOR_BLACK = "#31372B";

const SW = 8;
const W = 1600;
const H = 900;

/* Clean black stroke for line art and contours */
const S = {
  fill: "none",
  stroke: COLOR_BLACK,
  strokeWidth: SW,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/* Stone fill for secondary surfaces, shapes, and character bodies */
const FILLED = { ...S, fill: COLOR_STONE } as const;

/* Coral fill for restrained brand emphasis and highlights */
const ACCENT = { ...S, fill: COLOR_CORAL } as const;

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_IO: [number, number, number, number] = [0.65, 0, 0.35, 1];

/* Central timeline: scene durations in seconds; the final logo reveal holds before looping. */
const TIMELINE = [2, 2, 2, 2, 2, 2, 3, 3] as const;

/* ───────────────────────── Shared pieces ───────────────────────── */
/** Minimalist hand, wrist at (0,0), index finger pointing right (tip at x=260). */
const Hand = memo(() => (
  <g {...FILLED}>
    <path d="M-260 -70 H0 M-260 70 H0" fill="none" />
    <path d="M30 -55 Q40 -112 95 -102 Q118 -96 106 -68" />
    <path d="M95 -30 H235 Q260 -30 260 -12 Q260 6 235 6 H95" />
    <path d="M95 10 H200 Q220 10 220 26 Q220 42 200 42 H95" />
    <path d="M0 -55 H95 V70 H0 Z" />
    <path d="M95 46 H175 Q192 46 192 58 Q192 70 175 70 H95" />
  </g>
));

/* ───────────────────────── Scene 1 · Delivery box ───────────────────────── */
const SceneBox = memo(() => (
  <g>
    <motion.g
      initial={{ x: 0 }}
      animate={{ x: [0, 0, 300] }}
      transition={{ duration: 2, times: [0, 0.45, 1], ease: EASE_IO }}
    >
      <motion.g
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
        style={{ originX: 0.5, originY: 0.5 }}
      >
        <g transform="translate(800 450)">
          <rect x="-150" y="-120" width="300" height="240" rx="14" {...FILLED} />
          <path d="M-150 -50 H150" {...S} />
          {/* Coral accent circle badge with white delivery arrow */}
          <circle cx="0" cy="25" r="44" fill={COLOR_CORAL} stroke={COLOR_BLACK} strokeWidth={SW} />
          <path d="M-22 5 L0 30 L22 5 M0 30 V52" fill="none" stroke="#FFFFFF" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
          <motion.path
            {...S}
            d="M150 0 C 300 -50 450 50 620 0 L 660 -18 M620 0 L 660 18"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.7, delay: 0.8, ease: EASE_OUT }}
          />
        </g>
      </motion.g>
    </motion.g>
    <g transform="translate(0 450)">
      <motion.g
        initial={{ x: -450 }}
        animate={{ x: [-450, 390, 650] }}
        transition={{ duration: 2, times: [0, 0.45, 1], ease: EASE_IO }}
      >
        <Hand />
      </motion.g>
    </g>
  </g>
));

/* ───────────────────────── Scene 2 · Walking character ───────────────────────── */
const Limb = ({
  d,
  x,
  y,
  from,
  to,
  dur = 0.8,
  delay = 0,
}: {
  d: string;
  x: number;
  y: number;
  from: number;
  to: number;
  dur?: number;
  delay?: number;
}) => (
  <g transform={`translate(${x} ${y})`}>
    <motion.path
      {...S}
      d={d}
      animate={{ rotate: [from, to, from] }}
      transition={{ duration: dur, repeat: Infinity, ease: "easeInOut", delay }}
      style={{ originX: 0, originY: 0 }}
    />
  </g>
);

const SceneWalk = memo(() => (
  <g>
    <motion.path
      d="M-200 700 H1800"
      {...S}
      strokeDasharray="60 60"
      animate={{ strokeDashoffset: [0, -120] }}
      transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
    />
    <motion.g
      initial={{ x: -500, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 0.9, ease: EASE_OUT }}
    >
      <g transform="translate(800 560)">
        <motion.g
          animate={{ y: [0, -10, 0] }}
          transition={{ duration: 0.4, repeat: Infinity, ease: "easeInOut" }}
        >
          <Limb d="M0 0 V135 h34" x={0} y={0} from={-30} to={30} />
          <Limb d="M0 0 V135 h34" x={0} y={0} from={30} to={-30} />
          <circle cx="0" cy="-250" r="44" {...FILLED} />
          <path d="M0 -206 V-20" {...S} />
          <Limb d="M0 0 V110" x={0} y={-180} from={32} to={-32} />
          {/* Bag arm + swinging Coral tote bag */}
          <g transform="translate(0 -180)">
            <path d="M0 0 L50 60 L100 52" {...S} />
            <g transform="translate(100 52)">
              <motion.g
                animate={{ rotate: [7, -7, 7] }}
                transition={{ duration: 0.8, repeat: Infinity, ease: "easeInOut" }}
                style={{ originX: 0.5, originY: 0 }}
              >
                <rect x="-50" y="14" width="100" height="90" rx="10" {...ACCENT} />
                <path d="M-24 14 V0 H24 V14" {...S} />
                <path d="M-50 44 H50" {...S} />
              </motion.g>
            </g>
          </g>
        </motion.g>
      </g>
    </motion.g>
  </g>
));

/* ───────────────────────── Scene 3 · Lines & hands ───────────────────────── */
const LINE_L = ["M640 60 V840", "M640 60 Q720 450 640 840", "M640 60 Q600 450 640 840", "M640 60 V840"];
const LINE_R = ["M960 60 V840", "M960 60 Q880 450 960 840", "M960 60 Q1000 450 960 840", "M960 60 V840"];

const SceneLines = memo(() => (
  <g>
    <motion.path
      {...S}
      d={LINE_L[0]}
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1, d: LINE_L }}
      transition={{
        pathLength: { duration: 0.8, ease: EASE_IO },
        d: { duration: 1.2, delay: 0.8, times: [0, 0.35, 0.7, 1], ease: "easeInOut" },
      }}
    />
    <motion.path
      {...S}
      d={LINE_R[0]}
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1, d: LINE_R }}
      transition={{
        pathLength: { duration: 0.8, delay: 0.15, ease: EASE_IO },
        d: { duration: 1.2, delay: 0.8, times: [0, 0.35, 0.7, 1], ease: "easeInOut" },
      }}
    />
    <g transform="translate(0 450)">
      <motion.g
        initial={{ x: -450 }}
        animate={{ x: [-450, 380, 380, 340], y: [0, 0, -30, 20] }}
        transition={{ duration: 1.9, delay: 0.2, times: [0, 0.45, 0.7, 1], ease: EASE_IO }}
      >
        <Hand />
      </motion.g>
    </g>
    <g transform="translate(0 450)">
      <motion.g
        initial={{ x: 2050 }}
        animate={{ x: [2050, 1220, 1220, 1260], y: [0, 0, 30, -20] }}
        transition={{ duration: 1.9, delay: 0.2, times: [0, 0.45, 0.7, 1], ease: EASE_IO }}
      >
        <g transform="scale(-1 1)">
          <Hand />
        </g>
      </motion.g>
    </g>
  </g>
));

/* ───────────────────────── Scene 4 · DEPO bag ───────────────────────── */
const SceneBag = memo(() => (
  <motion.g
    initial={{ y: -800 }}
    animate={{ y: 0 }}
    transition={{ type: "spring", stiffness: 60, damping: 11, mass: 1.1 }}
  >
    <motion.g
      animate={{ rotate: [0, 7, -6, 4, -2, 0] }}
      transition={{ duration: 1.6, delay: 0.5, ease: "easeInOut" }}
      style={{ originX: 0.5, originY: 0 }}
    >
      <g transform="translate(800 450)">
        <path d="M-40 -700 V-250 M40 -700 V-250" {...S} />
        <path d="M-80 -110 Q-80 -230 0 -230 Q80 -230 80 -110" {...S} />
        <rect x="-60" y="-262" width="120" height="70" rx="32" {...ACCENT} />
        <path d="M-170 -110 H170 L205 270 H-205 Z" {...FILLED} />
        <text
          x="0"
          y="110"
          textAnchor="middle"
          fontFamily="'Arial Black', Helvetica, Arial, sans-serif"
          fontWeight={900}
          fontSize={92}
          fill={COLOR_BLACK}
        >
          {"=DEPO".split("").map((c, i) => (
            <motion.tspan
              key={i}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 + i * 0.09, duration: 0.3 }}
            >
              {c}
            </motion.tspan>
          ))}
        </text>
      </g>
    </motion.g>
  </motion.g>
));

/* ───────────────────────── Scene 5 · Burger ───────────────────────── */
const Layer = ({ i, children }: { i: number; children: React.ReactNode }) => (
  <motion.g
    animate={{ y: [0, -16, 0] }}
    transition={{ duration: 0.6, delay: 0.8 + i * 0.07, repeat: Infinity, repeatDelay: 0.2, ease: "easeInOut" }}
  >
    {children}
  </motion.g>
);

const SceneBurger = memo(() => (
  <g>
    <path d="M400 780 H1200" {...S} />
    <motion.g
      initial={{ y: -600, scaleX: 0.9, scaleY: 1.15 }}
      animate={{
        y: [-600, 0, -150, 0, -60, 0],
        scaleX: [0.9, 1.15, 0.95, 1.1, 1, 1],
        scaleY: [1.15, 0.82, 1.05, 0.88, 1, 1],
      }}
      transition={{ duration: 2, times: [0, 0.3, 0.5, 0.7, 0.85, 1], ease: "easeInOut" }}
      style={{ originX: 0.5, originY: 1 }}
    >
      <g transform="translate(800 770)">
        <Layer i={0}>
          {/* Top bun in Stone with Paper sesame seeds */}
          <path d="M-210 -340 Q-210 -480 0 -480 Q210 -480 210 -340 Z" {...FILLED} />
          {[[-90, -420], [0, -445], [90, -420], [-45, -385], [55, -380]].map(([x, y], k) => (
            <ellipse key={k} cx={x} cy={y} rx="12" ry="7" fill={COLOR_PAPER} stroke={COLOR_BLACK} strokeWidth={3} transform={`rotate(-20 ${x} ${y})`} />
          ))}
        </Layer>
        <Layer i={1}>
          {/* Lettuce wave */}
          <path d="M-225 -330 q35 34 70 0 t70 0 t70 0 t70 0 t70 0 t70 0 t70 0" {...S} fill="none" />
        </Layer>
        <Layer i={2}>
          {/* Tomato / savory slice in Coral accent */}
          <rect x="-200" y="-300" width="400" height="44" rx="14" {...ACCENT} />
          <path d="M-120 -300 V-256 M0 -300 V-256 M120 -300 V-256" {...S} />
        </Layer>
        <Layer i={3}>
          {/* Patty in solid Black */}
          <rect x="-215" y="-240" width="430" height="70" rx="35" fill={COLOR_BLACK} stroke={COLOR_BLACK} strokeWidth={SW} />
        </Layer>
        <Layer i={4}>
          {/* Cheese slice in Stone */}
          <path d="M-200 -150 L200 -150 L170 -110 L-170 -110 Z" {...FILLED} />
        </Layer>
        <Layer i={5}>
          {/* Bottom bun in Stone */}
          <path d="M-210 -90 H210 Q210 0 150 0 H-150 Q-210 0 -210 -90 Z" {...FILLED} />
        </Layer>
      </g>
    </motion.g>
  </g>
));

/* ───────────────────────── Scene 6 · Mouth ───────────────────────── */
const M_CLOSED = "M-230 0 Q0 -22 230 0 Q0 26 -230 0 Z";
const M_OPEN = "M-230 0 Q0 -100 230 0 Q0 210 -230 0 Z";

const SceneMouth = memo(() => (
  <g transform="translate(800 450)">
    <motion.g
      initial={{ scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.5, ease: EASE_OUT }}
    >
      <motion.path
        {...S}
        fill={COLOR_BLACK}
        d={M_CLOSED}
        animate={{ d: [M_CLOSED, M_OPEN, M_CLOSED, M_OPEN, M_CLOSED, M_OPEN, M_CLOSED] }}
        transition={{ duration: 1.7, delay: 0.35, times: [0, 0.18, 0.36, 0.54, 0.72, 0.88, 1], ease: "easeInOut" }}
      />
      {/* Tongue in Coral accent */}
      <motion.path
        d="M-120 70 Q0 10 120 70 Q0 140 -120 70 Z"
        fill={COLOR_CORAL}
        stroke={COLOR_CORAL}
        strokeWidth={SW}
        animate={{ opacity: [0, 1, 0, 1, 0, 1, 0] }}
        transition={{ duration: 1.7, delay: 0.35, times: [0, 0.18, 0.36, 0.54, 0.72, 0.88, 1] }}
      />
      <motion.path
        {...S}
        d="M-300 -40 Q-330 40 -290 110 M300 -40 Q330 40 290 110"
        animate={{ y: [0, 10, 0, 10, 0, 10, 0] }}
        transition={{ duration: 1.7, delay: 0.35, times: [0, 0.18, 0.36, 0.54, 0.72, 0.88, 1] }}
      />
    </motion.g>
    {/* Delicious food morsel flying in: Coral circle */}
    <motion.circle
      r="34"
      fill={COLOR_CORAL}
      stroke={COLOR_BLACK}
      strokeWidth={SW}
      initial={{ cx: -520, cy: -260, scale: 1, opacity: 1 }}
      animate={{ cx: 0, cy: 30, scale: 0, opacity: [1, 1, 0] }}
      transition={{ duration: 0.55, delay: 0.1, ease: EASE_IO }}
    />
  </g>
));

/* ───────────────────────── Scene 7 · Smile → spiral ───────────────────────── */
const N = 140;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

const target = (kind: 0 | 1 | 2, u: number): [number, number] => {
  if (kind === 0) return [200 + 1200 * u, 450 + 90 * Math.sin(u * Math.PI * 3)];
  if (kind === 1) return [450 + 700 * u, 340 + 280 * Math.sin(Math.PI * u)];
  const th = u * Math.PI * 6;
  const r = 12 + 320 * u;
  return [800 + r * Math.cos(th), 450 + r * Math.sin(th)];
};

const buildPath = (t: number) => {
  const k = t <= 1 ? 0 : 1;
  const e = ease(Math.min(Math.max(t - k, 0), 1));
  let d = "";
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const a = target(k as 0 | 1, u);
    const b = target((k + 1) as 1 | 2, u);
    d += `${i ? "L" : "M"}${lerp(a[0], b[0], e).toFixed(1)} ${lerp(a[1], b[1], e).toFixed(1)}`;
  }
  return d;
};

const SceneSmile = memo(() => {
  const t = useMotionValue(0);
  const len = useMotionValue(0);
  const d = useTransform(t, buildPath);
  const eyes = useTransform(t, [0.6, 1, 1.35], [0, 1, 0]);

  useEffect(() => {
    const a = animate(len, 1, { duration: 0.8, ease: EASE_IO });
    const b = animate(t, [0, 0, 1, 1, 2], {
      duration: 2.9,
      times: [0, 0.22, 0.52, 0.62, 0.97],
      ease: "easeInOut",
    });
    return () => {
      a.stop();
      b.stop();
    };
  }, [t, len]);

  return (
    <g>
      <motion.path {...S} d={d} style={{ pathLength: len }} />
      <motion.g style={{ opacity: eyes }}>
        <circle cx="670" cy="250" r="16" fill={COLOR_BLACK} />
        <circle cx="930" cy="250" r="16" fill={COLOR_BLACK} />
      </motion.g>
    </g>
  );
});

/* ───────────────────────── Scene 8 · Findora logo reveal ───────────────────────── */
const SceneLogo = memo(({ logoSrc }: { logoSrc?: string }) => (
  <g transform="translate(800 450)">
    {/* Subtle Stone dash orbit ring echoing the spiral from SceneSmile */}
    <motion.circle
      cx="0"
      cy="0"
      r="220"
      fill="none"
      stroke={COLOR_STONE}
      strokeWidth={SW}
      strokeDasharray="8 20"
      initial={{ scale: 0.6, opacity: 0, rotate: -70 }}
      animate={{ scale: [0.6, 1.06, 1], opacity: [0, 0.9, 0.45], rotate: 0 }}
      transition={{ duration: 0.9, ease: EASE_OUT }}
      style={{ originX: 0, originY: 0 }}
    />
    <motion.g
      initial={{ y: 35, opacity: 0, scale: 0.88 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      transition={{ duration: 0.75, delay: 0.2, ease: EASE_OUT }}
      style={{ originX: 0, originY: 0 }}
    >
      {logoSrc ? (
        <image
          href={logoSrc}
          x="-360"
          y="-80"
          width="720"
          height="160"
          preserveAspectRatio="xMidYMid meet"
        />
      ) : (
        <>
          <g transform="translate(-300 -65)">
            <rect x="-82" y="-82" width="164" height="164" rx="40" fill={COLOR_BLACK} stroke="#FAF7EE" strokeOpacity="0.24" strokeWidth="3" />
            <circle cx="0" cy="0" r="56" fill="none" stroke="#FAF7EE" strokeOpacity="0.22" strokeWidth="2.5" />
            <circle cx="0" cy="0" r="44" fill="none" stroke="#FAF7EE" strokeOpacity="0.58" strokeWidth="4" />
            <path d="M-21 25 V-23 H19 M-21 -1 H9" fill="none" stroke={COLOR_PAPER} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M23 23 L46 46" fill="none" stroke={COLOR_CORAL} strokeWidth="11" strokeLinecap="round" />
            <circle cx="10" cy="10" r="9.5" fill={COLOR_CORAL} />
            <circle cx="10" cy="10" r="3.5" fill={COLOR_PAPER} />
          </g>
          <text x="-175" y="-32" fontFamily="'Cormorant Garamond', Georgia, 'Times New Roman', serif" fontSize="116" fontWeight="700" fill={COLOR_BLACK}>
            Findora
          </text>
          <motion.g
            initial={{ opacity: 0, scale: 0.65 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.75, duration: 0.35, ease: EASE_OUT }}
            style={{ originX: 0.5, originY: 0.5 }}
          >
            <rect x="295" y="-114" width="96" height="48" rx="24" fill={COLOR_CORAL} />
            <text x="343" y="-81" textAnchor="middle" fontFamily="'Space Mono', monospace" fontSize="26" fontWeight="700" letterSpacing="2" fill="#FAF7EE">AI</text>
          </motion.g>
        </>
      )}
    </motion.g>
    {/* Grounding smile contour beneath brand logo in Coral accent */}
    <motion.path
      d="M-380 130 C-200 190 200 190 380 130"
      fill="none"
      stroke={COLOR_CORAL}
      strokeWidth={SW}
      strokeLinecap="round"
      initial={{ pathLength: 0, opacity: 0 }}
      animate={{ pathLength: 1, opacity: 0.85 }}
      transition={{ duration: 0.7, delay: 0.55, ease: EASE_IO }}
    />
  </g>
));

const SCENES = [SceneBox, SceneWalk, SceneLines, SceneBag, SceneBurger, SceneMouth, SceneSmile, SceneLogo];

/* ───────────────────────── Main component ───────────────────────── */
export interface MotionAnimationProps {
  loop?: boolean;
  /** Path or URL to the official logo asset (e.g. "/findora-logo.svg"). */
  logoSrc?: string;
  className?: string;
  style?: React.CSSProperties;
}

const MotionAnimation: React.FC<MotionAnimationProps> = ({
  loop = true,
  logoSrc = "/findora-logo.svg",
  className,
  style,
}) => {
  const [scene, setScene] = useState(0);
  const [run, setRun] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Detect user prefers-reduced-motion accessibility preference
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mediaQuery.matches);

    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, []);

  // Centralized timeline: one timer chain, fully cleaned up on unmount or run reset.
  useEffect(() => {
    if (prefersReducedMotion) {
      setScene(SCENES.length - 1);
      return;
    }

    const timers: number[] = [];
    let at = 0;
    TIMELINE.forEach((s, i) => {
      if (i > 0) timers.push(window.setTimeout(() => setScene(i), at * 1000));
      at += s;
    });
    if (loop) {
      timers.push(
        window.setTimeout(() => {
          setScene(0);
          setRun((r) => r + 1);
        }, (at + 0.8) * 1000)
      );
    }
    return () => timers.forEach(window.clearTimeout);
  }, [run, loop, prefersReducedMotion]);

  const activeSceneIndex = prefersReducedMotion ? SCENES.length - 1 : scene;
  const Scene = SCENES[activeSceneIndex];

  return (
    <div
      className={`findora-glass relative w-full flex items-center justify-center overflow-hidden rounded-2xl select-none ${className || ""}`}
      style={style}
    >
      <div className="w-full aspect-[16/9] overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
          style={{ display: "block", background: COLOR_PAPER }}
          role="img"
          aria-label="Findora local commerce motion animation"
        >
          {/* Paper #E9E0B5 canvas background blending directly into the hero surface */}
          <rect width={W} height={H} fill={COLOR_PAPER} />
          {prefersReducedMotion ? (
            <g>
              <SceneLogo logoSrc={logoSrc} />
            </g>
          ) : (
            <AnimatePresence mode="wait">
              <motion.g
                key={`${run}-${activeSceneIndex}`}
                initial={{ opacity: 0, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                style={{ originX: 0.5, originY: 0.5 }}
              >
                {activeSceneIndex === SCENES.length - 1 ? (
                  <SceneLogo logoSrc={logoSrc} />
                ) : (
                  <Scene />
                )}
              </motion.g>
            </AnimatePresence>
          )}
        </svg>
      </div>
    </div>
  );
};

export default memo(MotionAnimation);
