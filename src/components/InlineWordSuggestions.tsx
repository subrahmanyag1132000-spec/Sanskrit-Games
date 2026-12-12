import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Sparkles, Volume2, X } from 'lucide-react';
import { SANSKRIT_WORDS, type SanskritWord } from '../data/sanskritData';
import { WordVisual } from './WordVisual';

const FEATURED_SUGGESTION_IDS = [
  'simha',
  'gaja',
  'ashva',
  'vanara',
  'pushpa',
  'phala',
  'pathati',
  'dhavati',
];

function rankSuggestions(query: string, words: SanskritWord[], limit: number): SanskritWord[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    const byId = new Map(words.map((w) => [w.id, w]));
    const featured = FEATURED_SUGGESTION_IDS.map((id) => byId.get(id)).filter(
      (w): w is SanskritWord => Boolean(w),
    );
    return featured.slice(0, limit);
  }

  const scored: Array<{ word: SanskritWord; score: number }> = [];
  for (const w of words) {
    const dev = w.devanagari;
    const en = w.english.toLowerCase();
    const iast = w.iast.toLowerCase();
    const ph = w.phonetic.toLowerCase();

    let score = 0;
    if (dev === q || en === q || iast === q || ph === q) score = 100;
    else if (dev.startsWith(q) || en.startsWith(q) || iast.startsWith(q) || ph.startsWith(q)) score = 75;
    else if (dev.includes(q) || en.includes(q) || iast.includes(q) || ph.includes(q)) score = 45;
    else if (w.category.toLowerCase().includes(q)) score = 20;

    if (score > 0) {
      if (!w.id.startsWith('cpk-')) score += 8;
      scored.push({ word: w, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.word.english.localeCompare(b.word.english));
  return scored.slice(0, limit).map((s) => s.word);
}

interface InlineWordSuggestionsProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSelectWord: (word: SanskritWord) => void;
  words?: SanskritWord[];
  placeholder?: string;
  ariaLabel?: string;
  maxSuggestions?: number;
  className?: string;
}

/**
 * Compact, keyboard-accessible inline Sanskrit word suggestion input + dropdown panel.
 * Replaces floating toast/popup word notifications with contextual inline suggestions
 * directly anchored beneath the search input.
 */
export const InlineWordSuggestions: React.FC<InlineWordSuggestionsProps> = ({
  value,
  onChange,
  onSelectWord,
  words = SANSKRIT_WORDS,
  placeholder = 'Search English or Sanskrit word...',
  ariaLabel = 'Search Sanskrit words',
  maxSuggestions = 7,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listId = useRef(`sanskrit-suggestions-${Math.random().toString(36).slice(2, 8)}`).current;

  const suggestions = useMemo(
    () => rankSuggestions(value, words, maxSuggestions),
    [value, words, maxSuggestions],
  );

  useEffect(() => {
    setActiveIndex(-1);
  }, [value]);

  // Close cleanly when clicking or tapping outside the input + suggestion panel
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen]);

  const commitSelection = (word: SanskritWord) => {
    onSelectWord(word);
    setIsOpen(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      setActiveIndex(0);
      e.preventDefault();
      return;
    }
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      commitSelection(suggestions[activeIndex]);
    }
  };

  const trimmed = value.trim();

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <Search
        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          isOpen && activeIndex >= 0 && suggestions[activeIndex]
            ? `${listId}-opt-${suggestions[activeIndex].id}`
            : undefined
        }
        aria-label={ariaLabel}
        value={value}
        onFocus={() => setIsOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className="w-full min-h-[44px] pl-10 pr-9 py-2 bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-white/14 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0F766E] dark:focus:border-teal-400 shadow-xs transition-colors"
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setActiveIndex(-1);
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      {isOpen && (
        <div
          id={listId}
          role="listbox"
          aria-label="Sanskrit word suggestions"
          className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl bg-white/98 dark:bg-[#141B29]/98 backdrop-blur-md border-2 border-slate-200/90 dark:border-white/14 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.22)] dark:shadow-[0_16px_36px_-10px_rgba(0,0,0,0.65)] overflow-hidden"
        >
          <div className="px-3 py-1.5 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-2 bg-slate-50/80 dark:bg-[#182030]/90">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#0F766E] dark:text-teal-300">
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              {trimmed ? `Sanskrit Suggestions (${suggestions.length})` : 'Suggested Sanskrit Words'}
            </span>
            <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 hidden sm:inline">
              ↑↓ navigate · Enter select
            </span>
          </div>

          {suggestions.length === 0 ? (
            <div className="px-3.5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              No matching Sanskrit word found for “{trimmed}”.
            </div>
          ) : (
            <ul className="max-h-[min(300px,42vh)] overflow-y-auto overscroll-contain divide-y divide-slate-100/90 dark:divide-white/8">
              {suggestions.map((word, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li key={word.id} role="presentation">
                    <button
                      id={`${listId}-opt-${word.id}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseDown={(e) => {
                        // Keep dropdown open until click finishes (prevents premature blur)
                        e.preventDefault();
                      }}
                      onClick={() => commitSelection(word)}
                      className={`w-full min-h-[48px] px-3 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-teal-50 dark:bg-teal-950/55 text-slate-900 dark:text-white'
                          : 'hover:bg-slate-50 dark:hover:bg-white/6 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <WordVisual word={word} size="sm" animate={false} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-devanagari text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                            {word.devanagari}
                          </span>
                          <span className="text-xs font-bold text-[#0F766E] dark:text-teal-300 truncate">
                            {word.phonetic}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                          {word.english} <span aria-hidden="true">·</span> {word.category}
                        </div>
                      </div>
                      <Volume2
                        className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
