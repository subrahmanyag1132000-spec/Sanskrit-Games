import React, { useEffect, useState } from 'react';
import {
  KRIYAPADA_LAST_INDEX_KEY,
  KRIYAPADA_LOADER_ENTRIES,
  getInitialKriyapadaIndex,
  pickNextKriyapadaIndex,
} from '../data/kriyapadaLoaderData';

const ROTATE_INTERVAL_MS = 2500;
const SWAP_FADE_MS = 180;

/**
 * Lightweight, zero-dependency Sanskrit क्रियापदम् loading animation.
 * - Shows one verified क्रियापदम् with its धातुः, English meaning, and a meaningfully animated emoji.
 * - Cycles every 2.5 seconds in a randomized sequence without immediate repetition.
 * - Disappears immediately on unmount when the view or app is ready.
 */
export const KriyapadaLoader: React.FC = () => {
  const [index, setIndex] = useState<number>(() =>
    getInitialKriyapadaIndex(KRIYAPADA_LOADER_ENTRIES.length),
  );
  const [isSwapping, setIsSwapping] = useState(false);

  useEffect(() => {
    let swapTimer: number | null = null;
    const interval = window.setInterval(() => {
      setIsSwapping(true);
      swapTimer = window.setTimeout(() => {
        setIndex((prev) => {
          const next = pickNextKriyapadaIndex(prev, KRIYAPADA_LOADER_ENTRIES.length);
          try {
            window.sessionStorage?.setItem(KRIYAPADA_LAST_INDEX_KEY, String(next));
          } catch {
            // Ignore storage errors
          }
          return next;
        });
        setIsSwapping(false);
      }, SWAP_FADE_MS);
    }, ROTATE_INTERVAL_MS);

    return () => {
      window.clearInterval(interval);
      if (swapTimer !== null) window.clearTimeout(swapTimer);
    };
  }, []);

  const entry = KRIYAPADA_LOADER_ENTRIES[index] ?? KRIYAPADA_LOADER_ENTRIES[0];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${entry.verb}, dhatu ${entry.dhatu}, ${entry.meaning}`}
      className="min-h-[42vh] flex flex-col items-center justify-center px-6 py-12 text-center select-none"
    >
      <div
        className={`sf-kp-card ${isSwapping ? 'sf-kp-swap-out' : ''}`}
      >
        <div className="sf-kp-stage" aria-hidden="true">
          <div className="sf-kp-halo" />
          <span
            key={`${index}-${entry.verb}`}
            className={`sf-kp-emoji sf-kp-anim-${entry.anim}`}
          >
            {entry.emoji}
          </span>
        </div>

        <p className="sf-kp-verb font-devanagari text-slate-900 dark:text-white">
          {entry.verb}
        </p>

        <p className="sf-kp-dhatu font-devanagari text-blue-700/90 dark:text-blue-300">
          धातुः : {entry.dhatu}
        </p>

        <p className="sf-kp-meaning text-slate-600 dark:text-slate-300">
          {entry.meaning}
        </p>
      </div>

      <div className="sf-kp-dots" aria-hidden="true">
        <span className="sf-kp-dot" />
        <span className="sf-kp-dot" />
        <span className="sf-kp-dot" />
      </div>
    </div>
  );
};
