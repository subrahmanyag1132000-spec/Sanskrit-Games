import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SANSKRIT_WORDS, type SanskritWord } from '../../data/sanskritData';
import {
  VOCAB_ANIMATION_MANIFEST,
  VOCAB_ANIMATION_STATS,
  type VocabAnimationEntry,
} from '../../data/vocabAnimationManifest';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import { WordVisual } from '../WordVisual';

type AuditFilter = 'all' | 'animated' | 'missing' | 'custom' | 'mismapped';

interface MismappedRecord {
  itemKey: string;
  reason: string;
  sanskritText?: string;
  itemLabel: string;
  animationUrl?: string;
}

interface VocabAnimationAuditModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Developer-only Vocabulary Animation Audit & Asset Manager Modal.
 * Strictly gated behind server-verified `isDeveloperAuthenticated` — NEVER rendered for ordinary learners.
 * Inspects all 868 vocabulary words, custom overrides, missing animations, and any mis-mapped/orphaned overrides.
 */
export const VocabAnimationAuditModal: React.FC<VocabAnimationAuditModalProps> = ({
  open,
  onClose,
}) => {
  const {
    isDeveloperAuthenticated,
    overrides,
    openItemEditor,
    openRecycleBin,
    recycleBinCount,
  } = useDeveloperMode();

  const [filter, setFilter] = useState<AuditFilter>('all');
  const [search, setSearch] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(40);

  const wordById = useMemo(
    () => new Map<string, SanskritWord>(SANSKRIT_WORDS.map((w) => [w.id, w])),
    [],
  );

  const manifestById = useMemo(
    () => new Map<string, VocabAnimationEntry>(VOCAB_ANIMATION_MANIFEST.map((e) => [e.wordId, e])),
    [],
  );

  const auditSummary = useMemo(() => {
    let customAnimatedCount = 0;
    let effectiveAnimatedCount = 0;
    let missingCount = 0;
    const mismapped: MismappedRecord[] = [];

    // 1. Audit every vocabulary word
    for (const word of SANSKRIT_WORDS) {
      const ov = overrides[`word:${word.id}`];
      const manifestEntry = manifestById.get(word.id);
      const hasCustomAnim = Boolean(ov?.animation?.url);
      const hasBuiltInAnim = manifestEntry?.status === 'animated';

      if (hasCustomAnim) customAnimatedCount += 1;
      if (hasCustomAnim || hasBuiltInAnim) {
        effectiveAnimatedCount += 1;
      } else {
        missingCount += 1;
      }

      if (ov?.animation && ov.sanskritText && ov.sanskritText.trim() !== word.devanagari) {
        mismapped.push({
          itemKey: ov.itemKey,
          reason: `Devanagari mismatch: override says "${ov.sanskritText}" but word:${word.id} is "${word.devanagari}"`,
          sanskritText: ov.sanskritText,
          itemLabel: ov.itemLabel,
          animationUrl: ov.animation.url,
        });
      }
    }

    // 2. Detect orphaned or unknown word:* animation overrides
    for (const ov of Object.values(overrides)) {
      if (!ov.itemKey.startsWith('word:')) continue;
      if (!ov.animation?.url) continue;
      const rawId = ov.itemKey.slice(5);
      if (!wordById.has(rawId)) {
        mismapped.push({
          itemKey: ov.itemKey,
          reason: `Orphaned mapping: "${ov.itemKey}" does not match any active Sanskrit word ID.`,
          sanskritText: ov.sanskritText,
          itemLabel: ov.itemLabel,
          animationUrl: ov.animation.url,
        });
      }
    }

    return {
      totalWords: SANSKRIT_WORDS.length,
      effectiveAnimatedCount,
      customAnimatedCount,
      missingCount,
      mismapped,
    };
  }, [overrides, manifestById, wordById]);

  const filteredWords = useMemo(() => {
    if (filter === 'mismapped') return [];
    const q = search.trim().toLowerCase();

    return SANSKRIT_WORDS.filter((word) => {
      const ov = overrides[`word:${word.id}`];
      const manifestEntry = manifestById.get(word.id);
      const hasCustom = Boolean(ov?.animation?.url);
      const hasBuiltIn = manifestEntry?.status === 'animated';

      if (filter === 'animated' && !hasCustom && !hasBuiltIn) return false;
      if (filter === 'missing' && (hasCustom || hasBuiltIn)) return false;
      if (filter === 'custom' && !hasCustom) return false;

      if (q) {
        return (
          word.id.toLowerCase().includes(q) ||
          word.devanagari.includes(q) ||
          word.english.toLowerCase().includes(q) ||
          word.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [filter, search, overrides, manifestById]);

  if (!open || !isDeveloperAuthenticated) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Developer Vocabulary Animation Audit"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-teal-50 to-amber-50/70 border-b border-slate-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 truncate">
                Vocabulary Animation Audit &amp; Manager
              </h2>
              <p className="text-xs text-slate-600 truncate">
                {auditSummary.effectiveAnimatedCount}/{auditSummary.totalWords} animated ·{' '}
                {(VOCAB_ANIMATION_STATS.totalGzipBytes / 1024).toFixed(1)} KB total gzipped · avg{' '}
                {VOCAB_ANIMATION_STATS.averageGzipBytes} B/word
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openRecycleBin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-amber-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Bin{recycleBinCount > 0 ? ` (${recycleBinCount})` : ''}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close animation audit"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'all', label: `All (${auditSummary.totalWords})` },
                { id: 'animated', label: `Animated (${auditSummary.effectiveAnimatedCount})` },
                { id: 'missing', label: `Needs Animation (${auditSummary.missingCount})` },
                { id: 'custom', label: `Custom (${auditSummary.customAnimatedCount})` },
                {
                  id: 'mismapped',
                  label: `Mis-mapped (${auditSummary.mismapped.length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  setVisibleLimit(40);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  filter === tab.id
                    ? tab.id === 'mismapped' && auditSummary.mismapped.length > 0
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleLimit(40);
              }}
              placeholder="Filter by ID, Sanskrit, English..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#0F766E]"
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {filter === 'mismapped' ? (
            auditSummary.mismapped.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-1.5">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="text-sm font-extrabold text-emerald-900">
                  Zero mis-mapped or orphaned vocabulary animations!
                </div>
                <p className="text-xs text-emerald-800/80">
                  All {auditSummary.effectiveAnimatedCount} animated words map cleanly to their exact Sanskrit Content IDs.
                </p>
              </div>
            ) : (
              auditSummary.mismapped.map((item) => (
                <div
                  key={item.itemKey}
                  className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 truncate">
                        {item.itemKey} · {item.sanskritText || item.itemLabel}
                      </div>
                      <div className="text-xs text-rose-700">{item.reason}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openItemEditor({
                        itemKey: item.itemKey,
                        sectionLabel: 'Words',
                        topicLabel: 'Reassign Animation',
                        itemLabel: item.itemLabel,
                        sanskritText: item.sanskritText,
                        supportsVisual: true,
                        supportsAudio: false,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shrink-0 cursor-pointer"
                  >
                    Inspect / Reassign
                  </button>
                </div>
              ))
            )
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredWords.slice(0, visibleLimit).map((word) => {
                  const manifestEntry = manifestById.get(word.id);
                  const ov = overrides[`word:${word.id}`];
                  const hasCustom = Boolean(ov?.animation?.url);
                  const isAnimated = hasCustom || manifestEntry?.status === 'animated';

                  return (
                    <div
                      key={word.id}
                      className="rounded-2xl border border-slate-200 bg-white hover:border-teal-300 p-3 flex items-center gap-3 transition-colors"
                    >
                      <WordVisual word={word} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <span className="font-devanagari text-base font-extrabold text-slate-900">
                            {word.devanagari}
                          </span>
                          <span className="text-xs font-bold text-slate-700 truncate">
                            {word.english}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          word:{word.id} · {word.category}
                          {manifestEntry && manifestEntry.sizeBytes > 0
                            ? ` · ${manifestEntry.gzipBytes} B gz`
                            : ''}
                        </div>
                        <div className="text-[11px] font-semibold mt-0.5 truncate">
                          {hasCustom ? (
                            <span className="text-amber-700">Custom developer animation active</span>
                          ) : isAnimated ? (
                            <span className="text-teal-700">
                              {manifestEntry?.tier === 'bespoke-hero'
                                ? 'Bespoke animated SVG'
                                : manifestEntry?.tier === 'concept-visual'
                                  ? 'Visual concept animation'
                                  : 'Semantic scene animation'}
                            </span>
                          ) : (
                            <span className="text-slate-500">Static visual fallback (upload animation)</span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          openItemEditor({
                            itemKey: `word:${word.id}`,
                            sectionLabel: 'Words',
                            topicLabel: word.category,
                            itemLabel: `${word.devanagari} — ${word.english}`,
                            sanskritText: word.devanagari,
                            phoneticHint: word.phonetic,
                            language: 'sa',
                            defaultEmoji: word.emoji,
                            supportsVisual: true,
                            supportsAudio: true,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-amber-100 text-slate-800 text-xs font-bold shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                    </div>
                  );
                })}
              </div>

              {filteredWords.length > visibleLimit && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 40)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-800 cursor-pointer"
                  >
                    Show more ({filteredWords.length - visibleLimit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
