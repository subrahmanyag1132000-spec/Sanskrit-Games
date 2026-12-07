import React, { useEffect, useRef, useState } from 'react';
import { Star, X } from 'lucide-react';

export interface CelebrationEvent {
  id: number;
  starsEarned: number;
  title: string;
  subtitle?: string;
}

interface StarConfettiOverlayProps {
  event: CelebrationEvent | null;
  onDone: () => void;
}

type ParticleShape = 'star' | 'ribbon' | 'dot';

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  strokeColor?: string;
  shape: ParticleShape;
  rotation: number;
  rotationSpeed: number;
  tilt: number;
  tiltSpeed: number;
  swayPhase: number;
  swaySpeed: number;
  gravity: number;
  drag: number;
  alpha: number;
  fadeStartMs: number;
  lifeMs: number;
}

const CONFETTI_COLORS = [
  '#D97706', // Warm gold
  '#FBBF24', // Star yellow
  '#1D4ED8', // Deep royal blue
  '#15803D', // Fresh green
  '#0F766E', // Calm teal
  '#6D28D9', // Creative violet
  '#EA580C', // Warm orange
];

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  outerRadius: number,
  innerRadius: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function createBurstParticles(width: number, height: number, starsEarned: number): ConfettiParticle[] {
  const particles: ConfettiParticle[] = [];
  const starScale = Math.min(10, Math.max(1, starsEarned));
  const totalCount = 75 + starScale * 14;
  const heroStarCount = Math.min(28, 10 + starScale * 3);

  const origins = [
    { x: width * 0.18, y: height * 0.42, baseAngle: -Math.PI / 3.2 },
    { x: width * 0.82, y: height * 0.42, baseAngle: -Math.PI + Math.PI / 3.2 },
    { x: width * 0.5, y: height * 0.24, baseAngle: -Math.PI / 2 },
  ];

  for (let i = 0; i < totalCount; i++) {
    const origin = origins[i % origins.length];
    const isHeroStar = i < heroStarCount;
    const shape: ParticleShape = isHeroStar
      ? 'star'
      : i % 5 === 0
        ? 'dot'
        : 'ribbon';

    const spread = origin === origins[2] ? Math.PI * 1.15 : Math.PI * 0.65;
    const angle = origin.baseAngle + (Math.random() - 0.5) * spread;
    const speed = isHeroStar
      ? 6 + Math.random() * 8
      : 5 + Math.random() * 10;

    particles.push({
      x: origin.x + (Math.random() - 0.5) * 40,
      y: origin.y + (Math.random() - 0.5) * 24,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (isHeroStar ? 2.5 : 1.5),
      size: isHeroStar
        ? 10 + Math.random() * 7
        : shape === 'ribbon'
          ? 7 + Math.random() * 6
          : 4 + Math.random() * 3,
      color: isHeroStar
        ? Math.random() < 0.72
          ? '#F59E0B'
          : '#FBBF24'
        : CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      strokeColor: isHeroStar ? '#B45309' : undefined,
      shape,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.16,
      tilt: Math.random() * Math.PI * 2,
      tiltSpeed: 0.08 + Math.random() * 0.12,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.04 + Math.random() * 0.04,
      gravity: isHeroStar ? 0.16 + Math.random() * 0.06 : 0.19 + Math.random() * 0.08,
      drag: 0.985,
      alpha: 1,
      fadeStartMs: 1850 + Math.random() * 750,
      lifeMs: 2800 + Math.random() * 900,
    });
  }

  return particles;
}

export const StarConfettiOverlay: React.FC<StarConfettiOverlayProps> = ({ event, onDone }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const [bannerVisible, setBannerVisible] = useState(false);

  useEffect(() => {
    if (!event) {
      setBannerVisible(false);
      return;
    }

    setBannerVisible(true);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const dismissTimer = window.setTimeout(() => {
      setBannerVisible(false);
      onDoneRef.current();
    }, 2900);

    if (prefersReducedMotion) {
      return () => window.clearTimeout(dismissTimer);
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => window.clearTimeout(dismissTimer);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return () => window.clearTimeout(dismissTimer);
    }

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resizeCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const particles = createBurstParticles(width, height, event.starsEarned);
    const startTime = performance.now();
    let lastTime = startTime;
    let rafId = 0;

    const render = (now: number) => {
      const elapsed = now - startTime;
      const dtScale = Math.min(2, (now - lastTime) / 16.67);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      let aliveCount = 0;

      for (const p of particles) {
        if (elapsed > p.lifeMs) continue;

        p.vx *= Math.pow(p.drag, dtScale);
        p.vy = p.vy * Math.pow(p.drag, dtScale) + p.gravity * dtScale;
        p.swayPhase += p.swaySpeed * dtScale;
        p.x += (p.vx + Math.sin(p.swayPhase) * 0.7) * dtScale;
        p.y += p.vy * dtScale;
        p.rotation += p.rotationSpeed * dtScale;
        p.tilt += p.tiltSpeed * dtScale;

        if (elapsed > p.fadeStartMs) {
          const fadeProgress = (elapsed - p.fadeStartMs) / Math.max(1, p.lifeMs - p.fadeStartMs);
          p.alpha = Math.max(0, 1 - fadeProgress);
        }

        if (p.alpha <= 0.01 || p.y > height + 40) continue;
        aliveCount++;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.shape === 'star') {
          const shimmer = 0.85 + Math.abs(Math.cos(p.tilt)) * 0.25;
          ctx.scale(shimmer, shimmer);
          ctx.fillStyle = p.color;
          drawFivePointStar(ctx, p.size, p.size * 0.46);
          if (p.strokeColor) {
            ctx.strokeStyle = p.strokeColor;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
        } else if (p.shape === 'ribbon') {
          ctx.scale(1, Math.max(0.22, Math.abs(Math.cos(p.tilt))));
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      if (aliveCount > 0 && elapsed < 3850) {
        rafId = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.clearTimeout(dismissTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [event]);

  if (!event || !bannerVisible) return null;

  const displayStarIcons = Math.min(5, Math.max(1, event.starsEarned));

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 z-50 pointer-events-none"
      />

      <div
        role="status"
        aria-live="polite"
        className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md pointer-events-auto animate-pop"
      >
        <div className="bevel-highlight bg-white/98 dark:bg-[#182030]/98 border-2 border-amber-300 dark:border-amber-500/45 shadow-[0_6px_0_rgba(217,119,6,0.22),0_18px_30px_-10px_rgba(15,23,42,0.28)] rounded-2xl px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-[#D97706] dark:text-amber-300 flex items-center justify-center shrink-0">
              <Star className="w-6 h-6 fill-amber-500 text-amber-500" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: displayStarIcons }).map((_, idx) => (
                  <Star
                    key={idx}
                    className="w-4 h-4 fill-amber-400 text-amber-500"
                  />
                ))}
                {event.starsEarned > 5 && (
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-300 ml-1 tabular-nums">
                    +{event.starsEarned - 5}
                  </span>
                )}
              </div>

              <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight mt-0.5">
                +{event.starsEarned} {event.starsEarned === 1 ? 'Star' : 'Stars'} Earned!
              </p>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate mt-0.5">
                {event.title}
                {event.subtitle ? (
                  <>
                    {' '}
                    <span aria-hidden="true">·</span> {event.subtitle}
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setBannerVisible(false);
              onDone();
            }}
            aria-label="Dismiss celebration banner"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );
};
