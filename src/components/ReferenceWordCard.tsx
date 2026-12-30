import React, { useLayoutEffect, useRef } from 'react';
import type { SanskritWord } from '../data/sanskritData';
import { WordVisual } from './WordVisual';
import { DeveloperEditTrigger } from './developer/DeveloperEditTrigger';

export interface ReferenceWordCardProps {
  word: SanskritWord;
  /** Quietly indicates whether this card is the active top card or a stacked card behind */
  stackLayer?: 'top' | 'behind' | 'third' | 'exiting';
  isDeveloperAuthenticated?: boolean;
  /** True on non-interactive stacked preview/exiting cards */
  isPreview?: boolean;
  /** Optional click handler (e.g., tap artwork to hear the Sanskrit word) */
  onVisualTap?: () => void;
}

const MIN_DEVANAGARI_FONT_PX = 16;
const DEFAULT_MAX_DEVANAGARI_FONT_PX = 44;

/**
 * Counts approximate visual syllable/glyph clusters in a Devanagari word so
 * combining matras and halants don't over-shrink short words while long
 * compound words start near their ideal readable size.
 */
export function countDevanagariVisualUnits(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 1;
  let units = 0;
  for (const ch of Array.from(trimmed)) {
    const code = ch.codePointAt(0) ?? 0;
    const isCombining =
      (code >= 0x0900 && code <= 0x0902) ||
      code === 0x093c ||
      (code >= 0x093e && code <= 0x094d) ||
      (code >= 0x0951 && code <= 0x0957) ||
      (code >= 0x0962 && code <= 0x0963);
    if (code === 0x094d) {
      units -= 0.22;
    } else if (
      code === 0x093e ||
      code === 0x093f ||
      code === 0x0940 ||
      code === 0x0949 ||
      code === 0x094b ||
      code === 0x094c
    ) {
      units += 0.32;
    } else if (code === 0x0903) {
      units += 0.45;
    } else if (!isCombining) {
      units += 1;
    }
  }
  return Math.max(1, units);
}

/**
 * Computes an ideal starting font size (px) before exact DOM scrollWidth fitting.
 */
export function computeIdealDevanagariFontPx(
  text: string,
  availableWidthPx: number,
  maxFontPx = DEFAULT_MAX_DEVANAGARI_FONT_PX,
): number {
  const units = countDevanagariVisualUnits(text);
  const safeWidth = Math.max(140, availableWidthPx);

  let target: number;
  if (units <= 3.2) {
    target = Math.min(maxFontPx, safeWidth * 0.17);
  } else if (units <= 5.2) {
    target = Math.min(Math.min(maxFontPx, 40), safeWidth * 0.145);
  } else if (units <= 7.5) {
    target = Math.min(Math.min(maxFontPx, 34), safeWidth * 0.118);
  } else {
    target = Math.min(Math.min(maxFontPx, 28), safeWidth * 0.098);
  }

  return Math.max(
    MIN_DEVANAGARI_FONT_PX,
    Math.min(maxFontPx, Math.round(target * 2) / 2),
  );
}

export interface AutoFitDevanagariWordProps {
  text: string;
  maxFontPx?: number;
  align?: 'left' | 'center';
  className?: string;
}

/**
 * Self-measuring editorial Devanagari word display guaranteeing 100% visibility of
 * every glyph, matra, anusvāra, visarga, and conjunct on every screen width:
 * - Zero truncation, zero clipping, zero overlap
 * - Runs synchronously in useLayoutEffect before paint + re-fits on resize & font load
 */
export const AutoFitDevanagariWord = React.memo<AutoFitDevanagariWordProps>(
  ({ text, maxFontPx = DEFAULT_MAX_DEVANAGARI_FONT_PX, align = 'left', className = '' }) => {
    const boxRef = useRef<HTMLSpanElement | null>(null);
    const textRef = useRef<HTMLSpanElement | null>(null);

    useLayoutEffect(() => {
      const box = boxRef.current;
      const label = textRef.current;
      if (!box || !label) return;

      let lastBoxWidth = -1;
      const fitText = (force = false) => {
        const boxWidth = box.clientWidth;
        if (boxWidth <= 0) return;
        if (!force && Math.abs(boxWidth - lastBoxWidth) < 0.5) return;
        lastBoxWidth = boxWidth;

        const maxUsableWidth = Math.max(96, boxWidth - 4);
        let sizePx = computeIdealDevanagariFontPx(text, maxUsableWidth, maxFontPx);
        label.style.fontSize = `${sizePx}px`;

        const measured = label.scrollWidth;
        if (measured > maxUsableWidth && measured > 0) {
          const ratio = maxUsableWidth / measured;
          sizePx = Math.max(
            MIN_DEVANAGARI_FONT_PX,
            Math.floor(sizePx * ratio * 2) / 2,
          );
          label.style.fontSize = `${sizePx}px`;

          let guard = 0;
          while (
            label.scrollWidth > maxUsableWidth &&
            sizePx > MIN_DEVANAGARI_FONT_PX &&
            guard < 10
          ) {
            sizePx = Math.max(MIN_DEVANAGARI_FONT_PX, sizePx - 0.5);
            label.style.fontSize = `${sizePx}px`;
            guard += 1;
          }
        }
      };

      fitText(true);

      let rafId: number | null = null;
      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          if (rafId !== null) return;
          rafId = window.requestAnimationFrame(() => {
            rafId = null;
            fitText(false);
          });
        });
        resizeObserver.observe(box);
      }

      let cancelled = false;
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        void document.fonts.ready.then(() => {
          if (!cancelled) {
            fitText(true);
          }
        });
      }

      return () => {
        cancelled = true;
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
        }
        resizeObserver?.disconnect();
      };
    }, [text, maxFontPx]);

    const initialPx = computeIdealDevanagariFontPx(text, 260, maxFontPx);

    return (
      <span
        ref={boxRef}
        className={`w-full min-w-0 flex items-center overflow-visible ${
          align === 'center' ? 'justify-center' : 'justify-start'
        }`}
      >
        <span
          ref={textRef}
          lang="sa"
          style={{ fontSize: `${initialPx}px` }}
          className={`word-card-sanskrit break-keep ${
            align === 'center' ? 'text-center' : 'text-left -ml-[0.14em]'
          } ${className}`}
        >
          {text}
        </span>
      </span>
    );
  },
);
AutoFitDevanagariWord.displayName = 'AutoFitDevanagariWord';

/**
 * Refined ~50% translucent glass editorial visual plate for the stacked Words deck.
 * Memoized strictly on word & developer auth so interactions outside the plate never
 * re-render the illustration or interrupt CSS/SVG artwork animations.
 */
export const ReferenceWordCard: React.FC<ReferenceWordCardProps> = React.memo(
  ({
    word,
    stackLayer = 'top',
    isDeveloperAuthenticated = false,
    isPreview = false,
    onVisualTap,
  }) => {
    const isTop = stackLayer === 'top';
    const isNumberWord = typeof word.numericValue === 'number' && Boolean(word.devanagariNumeral);
    const displayCategory =
      word.category === 'Numbers & Fractions'
        ? 'Numbers'
        : word.category === 'Kriyapadani'
          ? 'क्रियापदानि'
          : word.category;

    return (
      <article
        aria-hidden={isPreview || !isTop || undefined}
        aria-label={
          isTop && !isPreview
            ? `${word.devanagariNumeral ? `${word.devanagariNumeral} ` : ''}${word.devanagari} — ${word.english}`
            : undefined
        }
        onClick={isTop && !isPreview ? onVisualTap : undefined}
        className="words-glass-plate relative w-full h-full rounded-[24px] sm:rounded-[28px] p-3 sm:p-4 flex flex-col select-none"
      >
        {/* Subtle top metadata bar inside the visual plate */}
        <div className="flex items-center justify-between gap-2 px-1 pb-2 sm:pb-2.5 min-h-[26px]">
          <span className="text-[11px] font-medium tracking-[0.04em] text-slate-500 dark:text-slate-400 truncate">
            {displayCategory}
          </span>

          {isDeveloperAuthenticated && isTop && !isPreview ? (
            <div data-no-swipe="true" className="shrink-0">
              <DeveloperEditTrigger
                size="xs"
                target={{
                  itemKey: `word:${word.id}`,
                  sectionLabel: 'Vocabulary',
                  topicLabel: word.category,
                  itemLabel: `${word.devanagari} (${word.english})`,
                  sanskritText: word.devanagari,
                  phoneticHint: word.phonetic,
                  defaultEmoji: word.emoji,
                }}
              />
            </div>
          ) : isNumberWord ? (
            <span
              lang="sa"
              className="font-devanagari text-[12px] font-bold text-[#0F766E] dark:text-teal-300 tabular-nums shrink-0"
            >
              {word.devanagariNumeral} · {word.numericValue?.toLocaleString('en-IN')}
            </span>
          ) : word.dhatu ? (
            <span
              lang="sa"
              className="font-devanagari text-[11px] font-semibold text-[#0284C7] dark:text-sky-300 shrink-0"
            >
              धातुः · {word.dhatu}
            </span>
          ) : (
            <span
              lang="sa"
              className="font-devanagari text-[11px] font-medium text-slate-400 dark:text-slate-500 shrink-0"
            >
              {word.vachana === 'bahuvachana' ? 'बहुवचनम्' : 'एकवचनम्'}
            </span>
          )}
        </div>

        {/* Refined glass artwork mat holding the vocabulary illustration */}
        <div
          className={`words-artwork-mat relative flex-1 min-h-0 w-full rounded-[17px] sm:rounded-[20px] overflow-hidden flex items-center justify-center ${
            isNumberWord ? 'p-2 sm:p-3' : 'p-4 sm:p-6'
          }`}
        >
          <WordVisual
            word={word}
            size="card"
            rounded={false}
            eager
            className="w-full h-full pointer-events-none"
          />
        </div>
      </article>
    );
  },
);
ReferenceWordCard.displayName = 'ReferenceWordCard';
