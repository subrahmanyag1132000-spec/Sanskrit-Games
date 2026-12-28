import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { AbhyasaExercise, AbhyasaQuestion } from '../../../shared/abhyasaTypes';
import { AbhyasaVisualScene } from './AbhyasaVisualScene';
import { SafeImage } from '../SafeImage';

interface AbhyasaVisualAuditModalProps {
  exercises: AbhyasaExercise[];
  onClose: () => void;
}

interface CoverAuditMeta {
  status: 'clear' | 'shared-flag' | 'verify-flag';
  label: string;
  note: string;
}

const UNIQUE_PRIMARY_COVERS: Readonly<Record<string, CoverAuditMeta>> = {
  'intro-names': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Two friendly children greeting & introducing themselves matches मम नाम / भवतः / भवत्याः.',
  },
  'sah-kah': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Same boy shown large in foreground (near) and tiny down a straight path (far).',
  },
  'saa-kaa': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Same girl shown large in foreground (near) and tiny down a straight path (far).',
  },
  'tat-kim': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Same wooden table and red storybook shown large (near) and tiny down a courtyard path (far).',
  },
  'aham-bhavan-bhavati': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Boy politely asking (?) facing smiling chef replying (...) — unmistakable 2-person conversation context.',
  },
  'aam-na-vaa': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Three crisp panels: apple + green checkmark (आम्), banana + red X (न), curious girl + golden ? (वा?).',
  },
  'vastunam-namani': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Bright tabletop flat-lay showing 8 distinct everyday objects (diya, bag, pot, pen, clock, spoon, garland, tree).',
  },
  'asti-nasti': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Same round wooden table split side-by-side: turquoise book present (left) vs completely empty (right).',
  },
  'atra-tatra-kutra': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Boy points straight down at glowing green flower right beside him (अत्र) vs red ball far on bench (तत्र).',
  },
  'tasya-etasya-kasya': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Boy linked with golden arrow to bicycle and girl linked with pink arrow to storybook — clear ownership concept.',
  },
  'kriyapadani-vartamana': {
    status: 'verify-flag',
    label: 'Verify Detail',
    note: 'Clearly shows reading, writing & running. Tiny decorative Devanagari-like letters appear on the open book cover.',
  },
  'kriyapadani-adeshatmaka': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Friendly teacher politely gesturing forward to two smiling children walking along the school garden path.',
  },
  'vastunam-bahuvachanapathah': {
    status: 'clear',
    label: 'Clear Match',
    note: 'Exact 1 → 3 singular-to-plural comparison: 1 boy with book → green arrow → 3 boys with books (zero dual).',
  },
};

const SHARED_COVER_REASONS: Readonly<Record<string, string>> = {
  'eshah-eshaa-etat': 'Shares 1.2 boy near-vs-far family cover. Question scenes inside show boy, girl, and objects distinctly.',
  'tasyah-etasyah-kasyah': 'Shares 3.4 ownership-link cover showing both boy & girl with golden/pink belonging arrows.',
  'ramah-ramasya-pustakam-pustakasya': 'Shares 3.4 ownership-link cover matching genitive (-स्य) relationships.',
  'sita-sitayah-janani-jananyah': 'Shares 3.4 ownership-link cover matching feminine genitive (-याः) relationships.',
  'kriyapadani-uttamapurusha': 'Shares 4.1A action-verbs cover. Question scenes inside show 2-person Q&A with animated verbs.',
  'gacchami-gacchatu': 'Shares 4.1B teacher-guiding cover. Question scenes inside now match each Sanskrit destination landmark.',
  'vastunam-lingabhedah': 'Shares 3.1 everyday-objects tabletop cover. Question scenes inside use neutral pastel pedestals (no answer leak).',
  'sah-te-ke': 'Shares 4.3+ exact 1 → 3 plural cover. Question scenes inside show 1 vs 3 distant males.',
  'eshah-ete-ke': 'Shares 4.3+ exact 1 → 3 plural cover. Question scenes inside show 1 vs 3 nearby males.',
  'saa-taah-kaah': 'Shares 4.3+ exact 1 → 3 plural cover. Question scenes inside show 1 vs 3 distant females.',
  'tat-tani-kani': 'Shares 4.3+ exact 1 → 3 plural cover. Question scenes inside show 1 vs 3 distant neuter objects.',
};

function getCoverMeta(exercise: AbhyasaExercise): CoverAuditMeta {
  const exact = UNIQUE_PRIMARY_COVERS[exercise.id];
  if (exact) return exact;
  return {
    status: 'shared-flag',
    label: 'Shared Cover Flag',
    note:
      SHARED_COVER_REASONS[exercise.id] ||
      'Cover image is shared with another topic and flagged for future dedicated illustration.',
  };
}

function getFilename(url: string): string {
  const parts = url.split('/');
  return parts[parts.length - 1] || url;
}

interface ConversationAudit {
  speaker: string;
  listener: string;
  target: string;
  pattern: string;
}

function getConversationAudit(q: AbhyasaQuestion): ConversationAudit {
  const m = q.questionMedia;
  const subj = m.subjectId || 'character/object';
  if (m.spatialMode === 'dialogue') {
    if (m.dialoguePose === 'self-role') {
      return {
        speaker: 'Left questioner (?) asking → Right role character replying (अहम्)',
        listener: 'Right role character listening, then self-identifying',
        target: `${subj} (highlighted in golden reply halo)`,
        pattern: '2-person Q&A (self-reply)',
      };
    }
    if (m.dialoguePose === 'address-male') {
      return {
        speaker: 'Left male character (?) gesturing',
        listener: 'Right male listener (blue highlight)',
        target: subj,
        pattern: 'Male-to-male respectful Q (भवान्)',
      };
    }
    if (m.dialoguePose === 'address-female') {
      return {
        speaker: 'Left female character (?) gesturing',
        listener: 'Right female listener (rose highlight)',
        target: subj,
        pattern: 'Female-to-female respectful Q (भवती)',
      };
    }
    if (m.dialoguePose === 'ask-male' || m.dialoguePose === 'ask-female') {
      return {
        speaker: `Left ${m.speakerRole || 'child'} (?) asking name`,
        listener: `Right ${m.addresseeRole || 'friend'} listening`,
        target: `Listener (${m.addresseeRole || 'friend'})`,
        pattern: '2-person name inquiry',
      };
    }
    return {
      speaker: `Left ${m.speakerRole || 'child'} introducing self (reply bubble)`,
      listener: `Right ${m.addresseeRole || 'friend'} listening`,
      target: 'Speaking child (golden halo)',
      pattern: '2-person self-introduction',
    };
  }
  if (m.spatialMode === 'distant' || m.spatialMode === 'plural-distant') {
    return {
      speaker: 'Foreground pointing child (?) looking up-right',
      listener: 'Learner / conversation partner',
      target: `Distant ${subj}${m.spatialMode === 'plural-distant' ? ' (3+ items)' : ''}`,
      pattern: 'Pointing at distant target',
    };
  }
  if (m.spatialMode === 'nearby' || m.spatialMode === 'plural-nearby') {
    return {
      speaker: 'Foreground presenter (?) looking right',
      listener: 'Learner / conversation partner',
      target: `Nearby ${subj}${m.spatialMode === 'plural-nearby' ? ' (3+ items)' : ''}`,
      pattern: 'Indicating nearby target',
    };
  }
  if (m.spatialMode === 'confirm-yes' || m.spatialMode === 'confirm-no' || m.spatialMode === 'confirm-ask') {
    return {
      speaker:
        m.spatialMode === 'confirm-yes'
          ? 'Left speaker confirming (✓ bubble)'
          : m.spatialMode === 'confirm-no'
            ? 'Correction scene / left speaker negating (✕ bubble)'
            : 'Left questioner asking (वा? bubble)',
      listener: 'Learner / conversation partner',
      target: m.claimedSubjectId ? `Not ${m.claimedSubjectId} → Actually ${subj}` : subj,
      pattern: m.spatialMode === 'confirm-ask' ? 'Yes/No question (वा?)' : 'Confirmation / Negation',
    };
  }
  if (m.spatialMode === 'action-self') {
    return {
      speaker: 'Left questioner (?) → Right self-actor replying',
      listener: 'Right actor performing the verb',
      target: `${subj} performing "${m.actionVerb || 'action'}"`,
      pattern: '2-person action Q&A (अहम् ... -मि)',
    };
  }
  if (m.spatialMode === 'action-imperative') {
    return {
      speaker: 'Left teacher/guide politely directing (arrow bubble)',
      listener: `Right actor (${subj})`,
      target: `Action "${m.actionVerb || 'action'}"`,
      pattern: 'Polite imperative instruction (-तु)',
    };
  }
  if (m.spatialMode === 'possession-ask') {
    return {
      speaker: 'Foreground questioner (?) asking whose',
      listener: 'Learner / conversation partner',
      target: `Unknown owner (?) → ${subj}`,
      pattern: 'Genitive question (कस्य/कस्याः)',
    };
  }
  if (m.spatialMode === 'possession') {
    return {
      speaker: m.proximity === 'far' ? 'Foreground pointer (distant owner)' : 'Narrator / visual link',
      listener: 'Learner',
      target: `${m.ownerId || 'owner'} → ${subj}`,
      pattern: 'Ownership link (-स्य / -आयाः)',
    };
  }
  return {
    speaker: m.spatialMode?.startsWith('location-') ? 'Speaker indicating place' : 'Narrator / visual observation',
    listener: 'Learner',
    target: subj,
    pattern: m.spatialMode || 'observation',
  };
}

function getQuestionUncertaintyNote(q: AbhyasaQuestion): string | null {
  const mode = q.questionMedia.spatialMode;
  if (mode === 'dialogue' && q.questionMedia.dialoguePose === 'self-role') {
    return 'Scene now shows BOTH questioner (?) and replying character (golden arrows + reply bubble). Confirm visual matches instruction text.';
  }
  if (mode === 'presence-no') return 'Verify empty container reads unmistakably absent (ghost reduced to 8%).';
  if (mode === 'location-elsewhere') return 'Double-check curved arrow direction reads clearly from empty box to target box.';
  if (mode === 'gender-badge') return 'Grammatical gender is abstract; relies on consistent blue/rose/amber medallion cues.';
  return null;
}

export const AbhyasaVisualAuditModal: React.FC<AbhyasaVisualAuditModalProps> = ({
  exercises,
  onClose,
}) => {
  const [sectionFilter, setSectionFilter] = useState<'all' | 'flagged' | 1 | 2 | 3 | 4>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAllQuestionsFor, setShowAllQuestionsFor] = useState<Record<string, boolean>>({});

  const stats = useMemo(() => {
    const totalQuestions = exercises.reduce((acc, ex) => acc + ex.questions.length, 0);
    let clearCount = 0;
    let verifyCount = 0;
    let sharedCount = 0;
    for (const ex of exercises) {
      const meta = getCoverMeta(ex);
      if (meta.status === 'clear') clearCount++;
      else if (meta.status === 'verify-flag') verifyCount++;
      else sharedCount++;
    }
    return { totalTopics: exercises.length, totalQuestions, clearCount, verifyCount, sharedCount };
  }, [exercises]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...exercises]
      .sort((a, b) => a.number - b.number)
      .filter((ex) => {
        const meta = getCoverMeta(ex);
        if (sectionFilter === 'flagged' && meta.status === 'clear') return false;
        if (typeof sectionFilter === 'number' && ex.section !== sectionFilter) return false;
        if (!q) return true;
        return (
          ex.code.toLowerCase().includes(q) ||
          ex.titleEnglish.toLowerCase().includes(q) ||
          ex.titleDevanagari.toLowerCase().includes(q) ||
          ex.coverImageUrl.toLowerCase().includes(q)
        );
      });
  }, [exercises, sectionFilter, search]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Abhyasa Visual Quality Audit Gallery"
    >
      <div className="w-full max-w-6xl max-h-[92vh] rounded-3xl bg-[#FAF6EE] dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85">
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#1D4ED8] dark:text-[#60A5FA]">
              <Eye className="w-4 h-4" />
              <span>Developer Visual Quality Audit</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              Abhyāsa Illustrations &amp; Live Animations Gallery
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {stats.totalTopics} topics · {stats.totalQuestions} questions ·{' '}
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                {stats.clearCount} clear unique
              </span>{' '}
              ·{' '}
              <span className="text-amber-700 dark:text-amber-400 font-bold">
                {stats.verifyCount} verify detail
              </span>{' '}
              ·{' '}
              <span className="text-rose-700 dark:text-rose-400 font-bold">
                {stats.sharedCount} shared covers flagged
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Visual Audit Gallery"
            className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="px-4 py-3 sm:px-6 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center gap-2 bg-white/60 dark:bg-slate-900/50">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: `All (${stats.totalTopics})` },
                { id: 'flagged', label: `Flagged (${stats.sharedCount + stats.verifyCount})` },
                { id: 1, label: 'Sec 1' },
                { id: 2, label: 'Sec 2' },
                { id: 3, label: 'Sec 3' },
                { id: 4, label: 'Sec 4' },
              ] as const
            ).map((tab) => (
              <button
                key={String(tab.id)}
                type="button"
                onClick={() => setSectionFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
                  sectionFilter === tab.id
                    ? 'bg-[#1D4ED8] text-white border-[#1E40AF]'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[180px] max-w-xs ml-auto">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topic, Sanskrit, filename…"
              className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-2 focus:outline-[#1D4ED8]"
            />
          </div>
        </div>

        {/* Scrollable Audit Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3">
          {filteredExercises.map((ex) => {
            const meta = getCoverMeta(ex);
            const isExpanded = expandedId === ex.id;
            const showAll = Boolean(showAllQuestionsFor[ex.id]);
            const visibleQs = showAll ? ex.questions : ex.questions.slice(0, 6);
            const badgeClass =
              meta.status === 'clear'
                ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                : meta.status === 'verify-flag'
                  ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                  : 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';

            return (
              <div
                key={ex.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-xs"
              >
                <div className="p-3 sm:p-4 flex flex-col sm:flex-row gap-3 sm:items-center">
                  {/* Static Cover Illustration */}
                  <div className="w-full sm:w-44 aspect-[16/9] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200/70 dark:border-slate-700">
                    <SafeImage
                      src={ex.coverImageUrl}
                      alt={`${ex.code} ${ex.titleEnglish}`}
                      fallbackTitle={ex.titleEnglish}
                      fallbackAccent="#1D4ED8"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Topic Metadata & Flag */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[11px] font-extrabold tabular-nums">
                        {ex.code}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold ${badgeClass}`}
                      >
                        {meta.status === 'clear' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {meta.label}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {ex.questions.length} Qs · {ex.status}
                      </span>
                    </div>

                    <div className="font-devanagari text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                      <span lang="sa">{ex.titleDevanagari}</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {ex.titleEnglish}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      {meta.note}
                    </p>
                    <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 break-all">
                      Cover asset: {getFilename(ex.coverImageUrl)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : ex.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                    <span>{isExpanded ? 'Hide Animations' : 'Inspect Questions'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Expandable Live Question Animation Previews */}
                {isExpanded && (
                  <div className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3 sm:p-4 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {visibleQs.map((q) => {
                        const correctOpt = q.options[q.correctIndex];
                        const uncertainty = getQuestionUncertaintyNote(q);
                        const conv = getConversationAudit(q);
                        return (
                          <div
                            key={q.id}
                            className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col"
                          >
                            <div className="aspect-[5/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <AbhyasaVisualScene media={q.questionMedia} compact />
                            </div>
                            <div className="p-2.5 space-y-1 text-[11px] flex-1">
                              <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                <span>Q{q.order} · {q.id}</span>
                                <span className="font-mono text-[#1D4ED8] dark:text-[#60A5FA]">
                                  {q.questionMedia.spatialMode}
                                </span>
                              </div>
                              <div className="font-devanagari text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                                <span lang="sa">{q.questionSentence}</span>
                              </div>
                              {q.instructionEn && (
                                <div className="text-slate-600 dark:text-slate-400 leading-snug">
                                  {q.instructionEn}
                                </div>
                              )}
                              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-0.5 text-[10px]">
                                <div>
                                  <span className="font-bold text-sky-700 dark:text-sky-400">Speaker:</span>{' '}
                                  <span className="text-slate-700 dark:text-slate-300">{conv.speaker}</span>
                                </div>
                                <div>
                                  <span className="font-bold text-violet-700 dark:text-violet-400">Listener:</span>{' '}
                                  <span className="text-slate-700 dark:text-slate-300">{conv.listener}</span>
                                </div>
                                <div>
                                  <span className="font-bold text-amber-700 dark:text-amber-400">Target:</span>{' '}
                                  <span className="text-slate-700 dark:text-slate-300">{conv.target}</span>
                                </div>
                              </div>
                              <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                  Answer:
                                </span>{' '}
                                <span lang="sa" className="font-devanagari font-bold text-slate-800 dark:text-slate-100">
                                  {correctOpt?.sentence}
                                </span>
                                {correctOpt?.englishHint && (
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {' '}
                                    ({correctOpt.englishHint})
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 break-all">
                                {conv.pattern} · subject={q.questionMedia.subjectId || '—'}
                                {q.questionMedia.actionVerb ? ` · verb=${q.questionMedia.actionVerb}` : ''}
                                {q.questionMedia.containerId ? ` · container=${q.questionMedia.containerId}` : ''}
                                {q.questionMedia.ownerId ? ` · owner=${q.questionMedia.ownerId}` : ''}
                              </div>
                              {uncertainty && (
                                <div className="mt-1 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-[10px] text-amber-800 dark:text-amber-300 font-semibold">
                                  Flag: {uncertainty}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {ex.questions.length > 6 && (
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() =>
                            setShowAllQuestionsFor((prev) => ({ ...prev, [ex.id]: !showAll }))
                          }
                          className="px-4 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA] cursor-pointer"
                        >
                          {showAll
                            ? 'Show first 6 questions'
                            : `Load all ${ex.questions.length} animated questions`}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AbhyasaVisualAuditModal;
