import React, { useEffect, useRef, useState } from 'react';
import { useDeveloperMode } from '../contexts/DeveloperModeContext';
import { getVocabAnimationAssetPath } from '../data/vocabAnimationPaths';
import {
  getCachedVocabAnimationSync,
  loadCachedVocabAnimation,
  useVocabAnimationPlayback,
} from '../utils/vocabAnimationCache';

export interface WordVisualWord {
  id?: string;
  english: string;
  emoji: string;
  devanagari?: string;
  actionAnim?: string;
}

interface WordVisualProps {
  word: WordVisualWord;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'card';
  className?: string;
  /** Set false to force lightweight static fallback (e.g., dense dropdown badges if desired) */
  animate?: boolean;
  /** Set false to render edge-to-edge inside a custom picture frame */
  rounded?: boolean;
  /** Set true on active & immediate prev/next swipe cards so animations are ready before entering viewport */
  eager?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<WordVisualProps['size']>, { box: string; text: string }> = {
  xs: { box: 'w-6 h-6', text: 'text-xl leading-none' },
  sm: { box: 'w-8 h-8', text: 'text-2xl leading-none' },
  md: { box: 'w-11 h-11', text: 'text-3xl leading-none' },
  lg: { box: 'w-14 h-14 sm:w-16 sm:h-16', text: 'text-4xl sm:text-5xl leading-none' },
  xl: { box: 'w-16 h-16 sm:w-20 sm:h-20', text: 'text-5xl leading-none' },
  card: { box: 'w-full h-full', text: 'text-[5.5rem] sm:text-[6.5rem] leading-none select-none' },
};

/**
 * Custom crisp static SVG illustrations for everyday/classroom Sanskrit words where Unicode
 * has no accurate emoji (Chalk, Slate, Rolling board, Rolling pin, Blackboard, Inkpot, Ruler, Charkha).
 */
function renderCustomIllustration(english: string): React.ReactNode | null {
  const lower = english.toLowerCase().trim();

  if (lower === 'chalk') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <rect x="6" y="10" width="52" height="44" rx="8" fill="#14532D" stroke="#92400E" strokeWidth="3.5" />
        <path d="M15 24 C20 19, 25 26, 30 21" stroke="#ECFDF5" strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
        <g transform="rotate(-24 34 36)">
          <rect x="18" y="31" width="30" height="9" rx="3" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.6" />
          <rect x="23" y="31" width="12" height="9" fill="#38BDF8" opacity="0.35" />
          <ellipse cx="48" cy="35.5" rx="2.4" ry="4.5" fill="#E2E8F0" />
        </g>
        <circle cx="49" cy="44" r="1.6" fill="#FFFFFF" opacity="0.9" />
        <circle cx="52" cy="40" r="1.2" fill="#FFFFFF" opacity="0.7" />
        <circle cx="45" cy="46" r="1.1" fill="#FFFFFF" opacity="0.7" />
      </svg>
    );
  }

  if (lower === 'slate') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <rect x="8" y="10" width="48" height="44" rx="6" fill="#B45309" stroke="#78350F" strokeWidth="2.5" />
        <rect x="14" y="16" width="36" height="32" rx="3" fill="#1E293B" />
        <path d="M22 28 H42 M22 36 H36" stroke="#F8FAFC" strokeWidth="2.6" strokeLinecap="round" opacity="0.9" />
        <circle cx="43" cy="36" r="2" fill="#FDE047" />
      </svg>
    );
  }

  if (lower === 'slate pencil') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <g transform="rotate(-38 32 32)">
          <rect x="10" y="27" width="38" height="10" rx="3" fill="#F1F5F9" stroke="#64748B" strokeWidth="2.2" />
          <path d="M48 27 L58 32 L48 37 Z" fill="#E2E8F0" stroke="#64748B" strokeWidth="2.2" strokeLinejoin="round" />
          <line x1="18" y1="27" x2="18" y2="37" stroke="#94A3B8" strokeWidth="2" />
        </g>
      </svg>
    );
  }

  if (lower === 'blackboard') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <rect x="6" y="11" width="52" height="36" rx="5" fill="#1E293B" stroke="#B45309" strokeWidth="4" />
        <path d="M16 24 H34 M16 32 H44" stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round" opacity="0.85" />
        <rect x="14" y="47" width="36" height="5" rx="2" fill="#92400E" />
        <rect x="38" y="44" width="9" height="3.5" rx="1" fill="#F8FAFC" />
      </svg>
    );
  }

  if (lower === 'rolling board') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <rect x="18" y="45" width="5" height="8" rx="2" fill="#92400E" />
        <rect x="41" y="45" width="5" height="8" rx="2" fill="#92400E" />
        <rect x="29.5" y="47" width="5" height="7" rx="2" fill="#78350F" />
        <ellipse cx="32" cy="36" rx="24" ry="13" fill="#B45309" stroke="#78350F" strokeWidth="2.4" />
        <ellipse cx="32" cy="32" rx="24" ry="12" fill="#D97706" stroke="#78350F" strokeWidth="2.4" />
        <ellipse cx="32" cy="32" rx="14" ry="7" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.6" />
      </svg>
    );
  }

  if (lower === 'rolling pin') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <g transform="rotate(-28 32 32)">
          <rect x="6" y="29" width="10" height="6" rx="3" fill="#92400E" stroke="#78350F" strokeWidth="1.8" />
          <rect x="48" y="29" width="10" height="6" rx="3" fill="#92400E" stroke="#78350F" strokeWidth="1.8" />
          <rect x="15" y="24" width="34" height="16" rx="6" fill="#D97706" stroke="#78350F" strokeWidth="2.2" />
          <line x1="21" y1="28" x2="43" y2="28" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </g>
      </svg>
    );
  }

  if (lower === 'inkpot') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <rect x="22" y="14" width="20" height="8" rx="2" fill="#334155" stroke="#0F172A" strokeWidth="2" />
        <path
          d="M22 22 L15 32 C13 35, 13 48, 18 52 H46 C51 48, 51 35, 49 32 L42 22 Z"
          fill="#2563EB"
          stroke="#1E3A8A"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <rect x="20" y="34" width="24" height="11" rx="2.5" fill="#EFF6FF" />
        <line x1="25" y1="39.5" x2="39" y2="39.5" stroke="#1D4ED8" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (lower === 'scale/ruler' || lower === 'ruler' || lower === 'scale') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <g transform="rotate(-32 32 32)">
          <rect x="6" y="23" width="52" height="18" rx="3" fill="#FBBF24" stroke="#B45309" strokeWidth="2.4" />
          {[14, 20, 26, 32, 38, 44, 50].map((x, idx) => (
            <line
              key={x}
              x1={x}
              y1="23"
              x2={x}
              y2={idx % 2 === 0 ? '33' : '29'}
              stroke="#78350F"
              strokeWidth="2"
              strokeLinecap="round"
            />
          ))}
        </g>
      </svg>
    );
  }

  if (lower === 'nib/pencil tip') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <path
          d="M32 8 L48 38 L40 54 H24 L16 38 Z"
          fill="#F59E0B"
          stroke="#78350F"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <line x1="32" y1="8" x2="32" y2="32" stroke="#78350F" strokeWidth="2.4" />
        <circle cx="32" cy="34" r="3.2" fill="#78350F" />
      </svg>
    );
  }

  if (lower.includes('spinning wheel') || lower.includes('charkha')) {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full" aria-hidden="true">
        <rect x="8" y="46" width="48" height="7" rx="3" fill="#92400E" />
        <circle cx="24" cy="30" r="14" fill="#FEF3C7" stroke="#B45309" strokeWidth="3.5" />
        <circle cx="24" cy="30" r="3.5" fill="#92400E" />
        <line x1="24" y1="16" x2="24" y2="44" stroke="#B45309" strokeWidth="2" />
        <line x1="10" y1="30" x2="38" y2="30" stroke="#B45309" strokeWidth="2" />
        <line x1="36" y1="23" x2="50" y2="38" stroke="#64748B" strokeWidth="2" />
        <rect x="47" y="34" width="6" height="12" rx="2" fill="#B45309" />
      </svg>
    );
  }

  return null;
}

export const WordVisual: React.FC<WordVisualProps> = ({
  word,
  size = 'md',
  className = '',
  animate = true,
  rounded = true,
  eager = false,
}) => {
  const { getItemOverride } = useDeveloperMode();
  const { animationsAllowed, reducedMotion, preference, browserDataSaver } = useVocabAnimationPlayback();
  const styles = SIZE_CLASSES[size];
  const radiusClass = rounded ? 'rounded-xl' : '';
  const override = word.id ? getItemOverride(`word:${word.id}`) : null;

  const manifestAnimPath = getVocabAnimationAssetPath(word.id, word.devanagari);
  const customAnimOverride =
    override?.activeVisualMode === 'animation' && override.animation?.url
      ? override.animation
      : null;

  // Generated vocabulary SVGs embed `@media(prefers-reduced-motion:reduce){*{animation:none!important}}`,
  // so reduced-motion users still see the exact subject illustration cleanly paused rather than a generic emoji.
  const canRenderVectorVisual =
    animationsAllowed || (reducedMotion && preference !== 'saver' && !browserDataSaver);

  const candidateAssetUrl =
    animate && canRenderVectorVisual
      ? customAnimOverride?.url ??
        (override?.activeVisualMode === 'image' || override?.activeVisualMode === 'video'
          ? null
          : manifestAnimPath)
      : null;

  const isVideoAnimation =
    Boolean(customAnimOverride) &&
    (customAnimOverride?.mimeType === 'video/webm' || customAnimOverride?.mimeType === 'video/mp4');

  const syncCachedSrc = isVideoAnimation
    ? candidateAssetUrl
    : getCachedVocabAnimationSync(candidateAssetUrl);

  const containerRef = useRef<HTMLSpanElement | null>(null);
  const [isVisible, setIsVisible] = useState<boolean>(() => eager || Boolean(syncCachedSrc));
  const [resolvedAnim, setResolvedAnim] = useState<{
    assetUrl: string;
    src: string;
  } | null>(() => (candidateAssetUrl && syncCachedSrc ? { assetUrl: candidateAssetUrl, src: syncCachedSrc } : null));

  // Lazy-load ONLY when visible in viewport (or immediately when eager for the 3 active deck cards)
  useEffect(() => {
    if (!candidateAssetUrl) {
      setIsVisible(false);
      return;
    }

    if (eager || getCachedVocabAnimationSync(candidateAssetUrl)) {
      setIsVisible(true);
      return;
    }

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '80px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [candidateAssetUrl, eager]);

  useEffect(() => {
    if (!candidateAssetUrl || !isVisible) {
      return;
    }

    if (isVideoAnimation) {
      setResolvedAnim({ assetUrl: candidateAssetUrl, src: candidateAssetUrl });
      return;
    }

    const immediate = getCachedVocabAnimationSync(candidateAssetUrl);
    if (immediate) {
      setResolvedAnim({ assetUrl: candidateAssetUrl, src: immediate });
      return;
    }

    let cancelled = false;
    void loadCachedVocabAnimation(candidateAssetUrl).then((cachedUrl) => {
      if (!cancelled && cachedUrl) {
        setResolvedAnim({ assetUrl: candidateAssetUrl, src: cachedUrl });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [candidateAssetUrl, isVisible, isVideoAnimation]);

  const resolvedAnimSrc =
    syncCachedSrc ?? (resolvedAnim?.assetUrl === candidateAssetUrl ? resolvedAnim.src : null);

  // 1. Developer custom animation override (WebM / MP4 / animated WebP / SVG / GIF)
  if (customAnimOverride && animationsAllowed && animate) {
    return (
      <span
        ref={containerRef}
        className={`relative inline-flex items-center justify-center shrink-0 align-middle overflow-hidden ${radiusClass} ${styles.box} ${className}`}
        title={customAnimOverride.altText || word.english}
      >
        {isVideoAnimation ? (
          isVisible ? (
            <video
              src={customAnimOverride.url}
              autoPlay
              loop
              muted
              playsInline
              preload={eager ? 'auto' : 'none'}
              className="w-full h-full object-contain"
            />
          ) : (
            <span className={styles.text} role="img" aria-label={word.english}>
              {word.emoji}
            </span>
          )
        ) : resolvedAnimSrc ? (
          <img
            src={resolvedAnimSrc}
            alt={customAnimOverride.altText || `${word.devanagari ?? ''} ${word.english}`.trim()}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        ) : (
          <>
            <span aria-hidden="true" className="words-plate-shimmer absolute inset-0 pointer-events-none" />
            <span className={`${styles.text} opacity-75`} role="img" aria-label={word.english}>
              {word.emoji}
            </span>
          </>
        )}
      </span>
    );
  }

  // 2. Developer custom video override
  if (override?.activeVisualMode === 'video' && override.video?.url) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 align-middle overflow-hidden ${radiusClass} bg-black ${styles.box} ${className}`}
      >
        <video
          src={override.video.url}
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          className="w-full h-full object-cover"
        />
      </span>
    );
  }

  // 3. Developer custom image override
  if (override?.activeVisualMode === 'image' && override.image?.url) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 align-middle overflow-hidden ${radiusClass} ${styles.box} ${className}`}
      >
        <img
          src={override.image.url}
          alt={override.image.altText || word.english}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </span>
    );
  }

  // 4. Built-in verified Vocabulary Animation (lazy-loaded + Cache API cached)
  if (candidateAssetUrl && manifestAnimPath) {
    const imgSrc = resolvedAnimSrc ?? (eager ? candidateAssetUrl : null);
    const fallbackStatic = renderCustomIllustration(word.english);
    return (
      <span
        ref={containerRef}
        className={`relative inline-flex items-center justify-center shrink-0 align-middle overflow-hidden ${radiusClass} ${styles.box} ${className}`}
        title={word.devanagari ? `${word.devanagari} — ${word.english}` : word.english}
      >
        {imgSrc ? (
          <img
            key={candidateAssetUrl}
            src={imgSrc}
            alt={`${word.devanagari ?? ''} — ${word.english}`.trim()}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
        ) : fallbackStatic ? (
          <>
            <span aria-hidden="true" className="words-plate-shimmer absolute inset-0 pointer-events-none" />
            {fallbackStatic}
          </>
        ) : (
          <>
            <span aria-hidden="true" className="words-plate-shimmer absolute inset-0 pointer-events-none" />
            <span className={`${styles.text} opacity-75`} role="img" aria-label={word.english}>
              {word.emoji}
            </span>
          </>
        )}
      </span>
    );
  }

  // 5. Lightweight static fallback (custom classroom SVG or emoji — never an unrelated animation!)
  const customSvg = renderCustomIllustration(word.english);

  if (customSvg) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 align-middle ${styles.box} ${className}`}
        role="img"
        aria-label={word.english}
      >
        {customSvg}
      </span>
    );
  }

  const actionAnimClass =
    animate && word.actionAnim ? `sf-kp-anim-${word.actionAnim} will-change-transform origin-center` : '';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${styles.text} ${actionAnimClass} ${className}`}
      role="img"
      aria-label={word.english}
    >
      {word.emoji}
    </span>
  );
};
