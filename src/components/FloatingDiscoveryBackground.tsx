import React, { useEffect, useRef, useState } from 'react';

/**
 * Findora AI Subtle Abstract Motion Background
 * 
 * Features:
 * - Palette: Paper #E9E0B5, Stone #D8CE9F, Coral #3C87B1, and Black #000000
 * - Gently flowing curved paths across the viewport with small dots, simple triangles,
 *   and short line segments moving smoothly along them
 * - Soft, low-contrast breathing circles that fade in and out gracefully
 * - Occasional subtle geometric elements drifting smoothly between paths and off screen
 * - Calm, premium, lightweight, behind all page content (z-0 / pointer-events-none)
 * - Strict accessibility: respects prefers-reduced-motion (renders a tranquil static frame)
 * - Power efficiency: pauses animation when tab is inactive (document.hidden)
 */

interface PathCurve {
  p0: { x: number; y: number };
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  p3: { x: number; y: number };
}

interface PathElement {
  pathIndex: number;
  t: number; // Progress along path [0, 1]
  speed: number;
  type: 'dot' | 'triangle' | 'segment';
  color: string;
  size: number;
  alpha: number;
}

interface SoftCircle {
  xRatio: number;
  yRatio: number;
  baseRadius: number;
  maxRadius: number;
  pulseSpeed: number;
  phase: number;
  colorType: 'champagne' | 'coral' | 'olive';
}

interface DriftingElement {
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: 'dot' | 'triangle' | 'cross';
  size: number;
  color: string;
  alpha: number;
  rotation: number;
  vRot: number;
}

export const FloatingDiscoveryBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let animationFrameId: number;
    let lastTime = performance.now();

    // Resize handler with balanced DPR to save GPU/CPU
    const handleResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    window.addEventListener('resize', handleResize);
    handleResize();

    // 4 Gently flowing architectural curves across screen
    const getPaths = (): PathCurve[] => [
      {
        p0: { x: -0.05 * width, y: 0.22 * height },
        p1: { x: 0.30 * width, y: 0.12 * height },
        p2: { x: 0.65 * width, y: 0.32 * height },
        p3: { x: 1.05 * width, y: 0.18 * height },
      },
      {
        p0: { x: -0.08 * width, y: 0.52 * height },
        p1: { x: 0.25 * width, y: 0.68 * height },
        p2: { x: 0.70 * width, y: 0.42 * height },
        p3: { x: 1.08 * width, y: 0.58 * height },
      },
      {
        p0: { x: -0.05 * width, y: 0.82 * height },
        p1: { x: 0.35 * width, y: 0.74 * height },
        p2: { x: 0.65 * width, y: 0.90 * height },
        p3: { x: 1.05 * width, y: 0.78 * height },
      },
      {
        p0: { x: 0.10 * width, y: -0.05 * height },
        p1: { x: 0.42 * width, y: 0.45 * height },
        p2: { x: 0.58 * width, y: 0.55 * height },
        p3: { x: 0.95 * width, y: 1.05 * height },
      },
    ];

    const getBezierPoint = (curve: PathCurve, t: number) => {
      const u = 1 - t;
      const tt = t * t;
      const uu = u * u;
      const uuu = uu * u;
      const ttt = tt * t;

      const x = uuu * curve.p0.x + 3 * uu * t * curve.p1.x + 3 * u * tt * curve.p2.x + ttt * curve.p3.x;
      const y = uuu * curve.p0.y + 3 * uu * t * curve.p1.y + 3 * u * tt * curve.p2.y + ttt * curve.p3.y;

      const dx = 3 * uu * (curve.p1.x - curve.p0.x) + 6 * u * t * (curve.p2.x - curve.p1.x) + 3 * tt * (curve.p3.x - curve.p2.x);
      const dy = 3 * uu * (curve.p1.y - curve.p0.y) + 6 * u * t * (curve.p2.y - curve.p1.y) + 3 * tt * (curve.p3.y - curve.p2.y);
      const angle = Math.atan2(dy, dx);

      return { x, y, angle };
    };

    const pathElements: PathElement[] = [
      { pathIndex: 0, t: 0.12, speed: 0.014, type: 'dot', color: '#F95C4B', size: 2.2, alpha: 0.22 },
      { pathIndex: 0, t: 0.38, speed: 0.012, type: 'segment', color: '#31372B', size: 12, alpha: 0.08 },
      { pathIndex: 0, t: 0.65, speed: 0.016, type: 'triangle', color: '#31372B', size: 4.0, alpha: 0.09 },
      { pathIndex: 0, t: 0.88, speed: 0.013, type: 'dot', color: '#C7B692', size: 2.8, alpha: 0.35 },

      { pathIndex: 1, t: 0.05, speed: 0.011, type: 'segment', color: '#F95C4B', size: 13, alpha: 0.14 },
      { pathIndex: 1, t: 0.28, speed: 0.015, type: 'dot', color: '#31372B', size: 2.0, alpha: 0.10 },
      { pathIndex: 1, t: 0.52, speed: 0.013, type: 'triangle', color: '#F95C4B', size: 4.5, alpha: 0.18 },
      { pathIndex: 1, t: 0.76, speed: 0.012, type: 'dot', color: '#C7B692', size: 3.2, alpha: 0.32 },
      { pathIndex: 1, t: 0.94, speed: 0.014, type: 'segment', color: '#31372B', size: 10, alpha: 0.08 },

      { pathIndex: 2, t: 0.18, speed: 0.013, type: 'triangle', color: '#31372B', size: 4.0, alpha: 0.09 },
      { pathIndex: 2, t: 0.45, speed: 0.016, type: 'dot', color: '#F95C4B', size: 2.3, alpha: 0.20 },
      { pathIndex: 2, t: 0.72, speed: 0.011, type: 'segment', color: '#C7B692', size: 14, alpha: 0.24 },
      { pathIndex: 2, t: 0.90, speed: 0.014, type: 'dot', color: '#31372B', size: 2.0, alpha: 0.08 },

      { pathIndex: 3, t: 0.22, speed: 0.012, type: 'dot', color: '#C7B692', size: 2.8, alpha: 0.28 },
      { pathIndex: 3, t: 0.58, speed: 0.014, type: 'segment', color: '#31372B', size: 12, alpha: 0.08 },
      { pathIndex: 3, t: 0.84, speed: 0.013, type: 'triangle', color: '#F95C4B', size: 4.0, alpha: 0.18 },
    ];

    // Ultra-soft ambient radial light orbs: Champagne Gold, Soft Coral Mist, Sage Olive Tint
    const softCircles: SoftCircle[] = [
      { xRatio: 0.16, yRatio: 0.22, baseRadius: 240, maxRadius: 310, pulseSpeed: 0.18, phase: 0.0, colorType: 'champagne' },
      { xRatio: 0.84, yRatio: 0.26, baseRadius: 220, maxRadius: 290, pulseSpeed: 0.15, phase: 1.6, colorType: 'coral' },
      { xRatio: 0.50, yRatio: 0.64, baseRadius: 270, maxRadius: 350, pulseSpeed: 0.14, phase: 3.1, colorType: 'champagne' },
      { xRatio: 0.14, yRatio: 0.80, baseRadius: 200, maxRadius: 270, pulseSpeed: 0.17, phase: 4.5, colorType: 'olive' },
      { xRatio: 0.86, yRatio: 0.82, baseRadius: 230, maxRadius: 300, pulseSpeed: 0.16, phase: 2.4, colorType: 'coral' },
    ];

    const driftingElements: DriftingElement[] = [
      { x: width * 0.25, y: height * 0.40, vx: 4, vy: -2.5, type: 'dot', size: 2.2, color: '#F95C4B', alpha: 0.18, rotation: 0, vRot: 0 },
      { x: width * 0.60, y: height * 0.20, vx: -5, vy: 3.5, type: 'triangle', size: 4.0, color: '#31372B', alpha: 0.07, rotation: 0.4, vRot: 0.16 },
      { x: width * 0.75, y: height * 0.62, vx: 3.5, vy: 4.2, type: 'cross', size: 5.0, color: '#31372B', alpha: 0.07, rotation: 0.2, vRot: 0.12 },
      { x: width * 0.35, y: height * 0.85, vx: -4.2, vy: -3.5, type: 'dot', size: 2.3, color: '#C7B692', alpha: 0.28, rotation: 0, vRot: 0 },
      { x: width * 0.90, y: height * 0.48, vx: -3.5, vy: 2.5, type: 'triangle', size: 4.0, color: '#F95C4B', alpha: 0.15, rotation: 1.0, vRot: -0.2 },
    ];

    const render = (now: number) => {
      if (document.hidden) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      // 1. Warm Alabaster / Parchment #FAF7EE base
      ctx.fillStyle = '#FAF7EE';
      ctx.fillRect(0, 0, width, height);

      // Warm Stone atmospheric gradient wash
      const ambientGrad = ctx.createLinearGradient(0, 0, width, height);
      ambientGrad.addColorStop(0, 'rgba(232, 222, 200, 0.28)');
      ambientGrad.addColorStop(0.5, 'rgba(250, 247, 238, 0.12)');
      ambientGrad.addColorStop(1, 'rgba(246, 244, 241, 0.40)');
      ctx.fillStyle = ambientGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Soft drifting ambient radial light orbs
      softCircles.forEach((circle) => {
        if (!prefersReducedMotion) {
          circle.phase += dt * circle.pulseSpeed;
        }
        const pulse = (Math.sin(circle.phase) + 1) * 0.5;
        const currentRadius = circle.baseRadius + pulse * (circle.maxRadius - circle.baseRadius);
        const cx = circle.xRatio * width;
        const cy = circle.yRatio * height;

        const circleGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, currentRadius);
        if (circle.colorType === 'coral') {
          const alpha = 0.04 + pulse * 0.04;
          circleGrad.addColorStop(0, `rgba(249, 92, 75, ${alpha})`);
          circleGrad.addColorStop(0.6, `rgba(249, 92, 75, ${alpha * 0.35})`);
          circleGrad.addColorStop(1, 'rgba(249, 92, 75, 0)');
        } else if (circle.colorType === 'olive') {
          const alpha = 0.03 + pulse * 0.025;
          circleGrad.addColorStop(0, `rgba(49, 55, 43, ${alpha})`);
          circleGrad.addColorStop(0.65, `rgba(49, 55, 43, ${alpha * 0.3})`);
          circleGrad.addColorStop(1, 'rgba(49, 55, 43, 0)');
        } else {
          const alpha = 0.24 + pulse * 0.16;
          circleGrad.addColorStop(0, `rgba(232, 222, 200, ${alpha})`);
          circleGrad.addColorStop(0.65, `rgba(232, 222, 200, ${alpha * 0.35})`);
          circleGrad.addColorStop(1, 'rgba(232, 222, 200, 0)');
        }

        ctx.fillStyle = circleGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, currentRadius, 0, Math.PI * 2);
        ctx.fill();
      });

      // 3. Gently flowing curved architectural paths
      const paths = getPaths();
      paths.forEach((curve, index) => {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(curve.p0.x, curve.p0.y);
        ctx.bezierCurveTo(curve.p1.x, curve.p1.y, curve.p2.x, curve.p2.y, curve.p3.x, curve.p3.y);
        ctx.strokeStyle = index % 2 === 0 ? 'rgba(205, 192, 165, 0.35)' : 'rgba(49, 55, 43, 0.045)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      });

      // 4. Advance path accents
      pathElements.forEach((elem) => {
        if (!prefersReducedMotion) {
          elem.t += dt * elem.speed;
          if (elem.t > 1) elem.t -= 1;
        }

        const curve = paths[elem.pathIndex];
        if (!curve) return;

        const { x, y, angle } = getBezierPoint(curve, elem.t);

        ctx.save();
        ctx.translate(x, y);

        if (elem.type === 'dot') {
          ctx.beginPath();
          ctx.arc(0, 0, elem.size, 0, Math.PI * 2);
          ctx.fillStyle = elem.color;
          ctx.globalAlpha = elem.alpha;
          ctx.fill();
        } else if (elem.type === 'triangle') {
          ctx.rotate(angle);
          const s = elem.size;
          ctx.beginPath();
          ctx.moveTo(s, 0);
          ctx.lineTo(-s * 0.8, -s * 0.55);
          ctx.lineTo(-s * 0.8, s * 0.55);
          ctx.closePath();
          ctx.fillStyle = elem.color;
          ctx.globalAlpha = elem.alpha;
          ctx.fill();
        } else if (elem.type === 'segment') {
          ctx.rotate(angle);
          const halfLen = elem.size / 2;
          ctx.beginPath();
          ctx.moveTo(-halfLen, 0);
          ctx.lineTo(halfLen, 0);
          ctx.strokeStyle = elem.color;
          ctx.lineWidth = 1.5;
          ctx.lineCap = 'round';
          ctx.globalAlpha = elem.alpha;
          ctx.stroke();
        }

        ctx.restore();
      });

      // 5. Subtle drifting elements
      driftingElements.forEach((drift) => {
        if (!prefersReducedMotion) {
          drift.x += drift.vx * dt;
          drift.y += drift.vy * dt;
          drift.rotation += drift.vRot * dt;

          if (drift.x < -20) drift.x = width + 20;
          if (drift.x > width + 20) drift.x = -20;
          if (drift.y < -20) drift.y = height + 20;
          if (drift.y > height + 20) drift.y = -20;
        }

        ctx.save();
        ctx.translate(drift.x, drift.y);
        ctx.rotate(drift.rotation);
        ctx.globalAlpha = drift.alpha;

        if (drift.type === 'dot') {
          ctx.beginPath();
          ctx.arc(0, 0, drift.size, 0, Math.PI * 2);
          ctx.fillStyle = drift.color;
          ctx.fill();
        } else if (drift.type === 'triangle') {
          const s = drift.size;
          ctx.beginPath();
          ctx.moveTo(s, 0);
          ctx.lineTo(-s * 0.7, -s * 0.6);
          ctx.lineTo(-s * 0.7, s * 0.6);
          ctx.closePath();
          ctx.fillStyle = drift.color;
          ctx.fill();
        } else if (drift.type === 'cross') {
          const s = drift.size;
          ctx.beginPath();
          ctx.moveTo(-s, 0);
          ctx.lineTo(s, 0);
          ctx.moveTo(0, -s);
          ctx.lineTo(0, s);
          ctx.strokeStyle = drift.color;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        ctx.restore();
      });

      if (!prefersReducedMotion) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, [prefersReducedMotion]);

  return (
    <div
      className="findora-liquid-canvas fixed inset-0 pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
      style={{
        zIndex: 0,
        backgroundColor: '#FAF7EE',
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
        }}
      />
      {/* Micro-fine 1px architectural blueprint grid */}
      <div
        aria-hidden="true"
        className="findora-blueprint-grid absolute inset-0 pointer-events-none"
      />
    </div>
  );
};

export const LiquidGlassBackground = FloatingDiscoveryBackground;
export default FloatingDiscoveryBackground;
