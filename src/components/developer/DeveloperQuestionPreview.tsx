import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileAudio,
  FileImage,
  Gamepad2,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { AbhyasaExercise, AbhyasaQuestion } from '../../../shared/abhyasaTypes';
import {
  CATEGORIES,
  GAME_CATALOG,
  PANINI_SUTRAS,
  SANDHI_PUZZLES,
  SANSKRIT_WORDS,
  VACHANA_PAIRS,
  type GameId,
  type SandhiPuzzle,
  type SanskritWord,
  type VachanaPair,
} from '../../data/sanskritData';
import { KRIYAPADA_WORDS } from '../../data/kriyapadaWordsData';
import { NUMBER_RANGE_BUCKETS, SANSKRIT_NUMBER_WORDS } from '../../data/sanskritNumbersData';
import { getVocabAnimationAssetPath } from '../../data/vocabAnimationPaths';
import { AbhyasaMediaPlayer } from '../abhyasa/AbhyasaMediaPlayer';
import { WordVisual } from '../WordVisual';
import { speakInstruction, speakSanskrit } from '../../utils/sound';

// ============================================================================
// Types
// ============================================================================

type PreviewSectionId =
  | 'abhyasa'
  | 'wordbook'
  | 'vachana'
  | 'sandhi'
  | 'arcade'
  | 'numbers'
  | 'kriyapada';

interface ExerciseWithValidation {
  exercise: AbhyasaExercise;
  validation?: {
    ok: boolean;
    errors: string[];
    warnings: string[];
  };
}

interface ImageInspectionResult {
  url: string;
  status:
    | 'ok-animated-webp'
    | 'static-webp'
    | 'ok-image'
    | 'ok-video'
    | 'missing'
    | 'invalid'
    | 'external-unverified';
  exists: boolean;
  isAnimatedWebp: boolean;
  frameCount: number;
  sizeBytes: number;
  note: string;
}

interface AudioInspectionResult {
  text: string;
  label: string;
  itemKey: string | null;
  status: 'mapped-dev-recording' | 'mapped-stored' | 'missing';
  source: string;
  assetId: string | null;
  voiceName: string | null;
  publicUrl: string | null;
  fileSizeBytes: number;
  durationSec: number | null;
  approvalStatus: string;
}

interface PreviewEntry {
  id: string;
  label: string;
  sublabel?: string;
  kind: PreviewSectionId;
  abhyasaExercise?: AbhyasaExercise;
  abhyasaQuestion?: AbhyasaQuestion;
  word?: SanskritWord;
  vachana?: VachanaPair;
  sandhi?: SandhiPuzzle;
  gameId?: GameId;
  optionsSummary?: Array<{ id: string; label: string; text: string; isCorrect?: boolean }>;
}

interface DeveloperQuestionPreviewProps {
  authHeaders: () => Record<string, string>;
}

const SECTION_META: Array<{ id: PreviewSectionId; label: string; sanskrit: string }> = [
  { id: 'abhyasa', label: 'Abhyāsa Lessons', sanskrit: 'अभ्यासः' },
  { id: 'wordbook', label: 'Wordbook (Vocabulary)', sanskrit: 'शब्दकोशः' },
  { id: 'vachana', label: 'Vachana Pairs (1↔Many)', sanskrit: 'वचनम्' },
  { id: 'sandhi', label: 'Sandhi Lab Puzzles', sanskrit: 'सन्धिः' },
  { id: 'arcade', label: 'Arcade Games (All 6)', sanskrit: 'क्रीडाः' },
  { id: 'numbers', label: 'Sanskrit Numbers', sanskrit: 'सङ्ख्याः' },
  { id: 'kriyapada', label: 'Kriyāpada Verbs', sanskrit: 'क्रियापदानि' },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ============================================================================
// Component
// ============================================================================

export const DeveloperQuestionPreview: React.FC<DeveloperQuestionPreviewProps> = ({
  authHeaders,
}) => {
  const [abhyasaItems, setAbhyasaItems] = useState<ExerciseWithValidation[]>([]);
  const [abhyasaLoading, setAbhyasaLoading] = useState(true);
  const [abhyasaError, setAbhyasaError] = useState<string | null>(null);

  // Selector state
  const [sectionId, setSectionId] = useState<PreviewSectionId>('abhyasa');
  const [lessonId, setLessonId] = useState<string>('');
  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [focusedOptionIndex, setFocusedOptionIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sandhiMode, setSandhiMode] = useState<'fuse' | 'missing' | 'identify-sutra'>('fuse');

  // Preview interaction state (strictly local & zero persistence!)
  const [revealAnswer, setRevealAnswer] = useState(false);
  const [selectedTestOption, setSelectedTestOption] = useState<number | null>(null);
  const [showInspector, setShowInspector] = useState(true);

  // Asset inspection state
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [imageResults, setImageResults] = useState<ImageInspectionResult[]>([]);
  const [audioResults, setAudioResults] = useState<AudioInspectionResult[]>([]);

  // Batch lesson scan state
  const [lessonScanLoading, setLessonScanLoading] = useState(false);
  const [lessonScanSummary, setLessonScanSummary] = useState<{
    totalImages: number;
    animWebp: number;
    staticOrOther: number;
    missing: number;
    invalid: number;
    totalAudio: number;
    mappedAudio: number;
    missingAudio: number;
  } | null>(null);

  // Fetch ALL Abhyāsa lessons (including unpublished/draft) through strictly authorized dev endpoint
  const loadAbhyasa = useCallback(async () => {
    setAbhyasaLoading(true);
    setAbhyasaError(null);
    try {
      const res = await fetch('/api/dev/preview/abhyasa', { headers: authHeaders() });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to load Abhyāsa lessons (${res.status}).`);
      }
      const data = await res.json();
      setAbhyasaItems(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setAbhyasaError(err instanceof Error ? err.message : 'Unable to load Abhyāsa lessons.');
    } finally {
      setAbhyasaLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadAbhyasa();
  }, [loadAbhyasa]);

  // Build lesson / category / game picker options for the selected section
  const lessonOptions = useMemo((): Array<{ id: string; label: string; count: number; badge?: string }> => {
    switch (sectionId) {
      case 'abhyasa':
        return abhyasaItems.map((row, idx) => ({
          id: row.exercise.id,
          label: `${idx + 1}. ${row.exercise.titleDevanagari} — ${row.exercise.titleEnglish}`,
          count: row.exercise.questions.length,
          badge: row.exercise.status === 'published' ? undefined : row.exercise.status,
        }));
      case 'wordbook':
        return CATEGORIES.map((cat) => ({
          id: cat,
          label: cat,
          count: SANSKRIT_WORDS.filter((w) => w.category === cat).length,
        })).filter((c) => c.count > 0);
      case 'vachana':
        return [
          { id: 'all', label: 'All Vachana Pairs', count: VACHANA_PAIRS.length },
          {
            id: 'masc',
            label: 'पुंल्लिङ्गम् (Masculine)',
            count: VACHANA_PAIRS.filter((p) => p.gender.includes('पुंल्लिङ्गम्')).length,
          },
          {
            id: 'fem',
            label: 'स्त्रीलिङ्गम् (Feminine)',
            count: VACHANA_PAIRS.filter((p) => p.gender.includes('स्त्रीलिङ्गम्')).length,
          },
          {
            id: 'neut',
            label: 'नपुंसकलिङ्गम् (Neuter)',
            count: VACHANA_PAIRS.filter((p) => p.gender.includes('नपुंसकलिङ्गम्')).length,
          },
        ];
      case 'sandhi':
        return [
          { id: 'all', label: 'All Sandhi Puzzles', count: SANDHI_PUZZLES.length },
          ...PANINI_SUTRAS.map((s) => ({
            id: s.id,
            label: `${s.sandhiDevanagari} (${s.sandhiEnglish})`,
            count: SANDHI_PUZZLES.filter((p) => p.sandhiType === s.id).length,
          })).filter((g) => g.count > 0),
        ];
      case 'arcade':
        return GAME_CATALOG.map((g) => ({
          id: g.id,
          label: `${g.title} (${g.sanskritTitle})`,
          count:
            g.id === 'sandhi-lab'
              ? SANDHI_PUZZLES.length
              : g.id === 'chitra-match'
                ? SANSKRIT_WORDS.length + VACHANA_PAIRS.length
                : SANSKRIT_WORDS.length,
        }));
      case 'numbers':
        return NUMBER_RANGE_BUCKETS.map((b) => ({
          id: b.id,
          label: `${b.label} (${b.devLabel})`,
          count: SANSKRIT_NUMBER_WORDS.filter(
            (w) => typeof w.numericValue === 'number' && w.numericValue >= b.minValue && w.numericValue <= b.maxValue,
          ).length,
        })).filter((b) => b.count > 0);
      case 'kriyapada':
        return [{ id: 'all', label: 'All Kriyāpada Verbs (क्रियापदानि)', count: KRIYAPADA_WORDS.length }];
      default:
        return [];
    }
  }, [sectionId, abhyasaItems]);

  // Keep lessonId valid whenever section changes
  useEffect(() => {
    if (lessonOptions.length === 0) {
      setLessonId('');
      return;
    }
    if (!lessonOptions.some((opt) => opt.id === lessonId)) {
      setLessonId(lessonOptions[0].id);
      setQuestionIndex(0);
      setFocusedOptionIndex(null);
      setSelectedTestOption(null);
      setLessonScanSummary(null);
    }
  }, [lessonOptions, lessonId]);

  // Build ordered list of preview entries for the active section + lesson
  const entries = useMemo((): PreviewEntry[] => {
    const qLower = searchQuery.trim().toLowerCase();
    const matchesSearch = (haystack: string) => !qLower || haystack.toLowerCase().includes(qLower);

    if (sectionId === 'abhyasa') {
      const found = abhyasaItems.find((r) => r.exercise.id === lessonId);
      if (!found) return [];
      return found.exercise.questions
        .map((q, idx) => ({
          id: q.id,
          label: `Q${idx + 1}: ${q.questionSentence}`,
          sublabel: q.instructionEn,
          kind: 'abhyasa' as const,
          abhyasaExercise: found.exercise,
          abhyasaQuestion: q,
          optionsSummary: q.options.map((opt, oi) => ({
            id: opt.id,
            label: OPTION_LETTERS[oi] || String(oi + 1),
            text: opt.sentence,
            isCorrect: oi === q.correctIndex,
          })),
        }))
        .filter((e) =>
          matchesSearch(
            `${e.label} ${e.sublabel || ''} ${(e.optionsSummary || []).map((o) => o.text).join(' ')}`,
          ),
        );
    }

    if (sectionId === 'wordbook') {
      return SANSKRIT_WORDS.filter((w) => w.category === lessonId)
        .filter((w) => matchesSearch(`${w.devanagari} ${w.iast} ${w.english} ${w.id}`))
        .map((w, idx) => ({
          id: w.id,
          label: `#${idx + 1}: ${w.devanagari} — ${w.english}`,
          sublabel: w.iast,
          kind: 'wordbook' as const,
          word: w,
        }));
    }

    if (sectionId === 'vachana') {
      return VACHANA_PAIRS.filter((p) => {
        if (lessonId === 'masc') return p.gender.includes('पुंल्लिङ्गम्');
        if (lessonId === 'fem') return p.gender.includes('स्त्रीलिङ्गम्');
        if (lessonId === 'neut') return p.gender.includes('नपुंसकलिङ्गम्');
        return true;
      })
        .filter((p) =>
          matchesSearch(
            `${p.singularDevanagari} ${p.pluralDevanagari} ${p.singularEnglish} ${p.pluralEnglish}`,
          ),
        )
        .map((p, idx) => ({
          id: p.id,
          label: `#${idx + 1}: ${p.singularDevanagari} → ${p.pluralDevanagari}`,
          sublabel: `${p.singularEnglish} → ${p.pluralEnglish}`,
          kind: 'vachana' as const,
          vachana: p,
        }));
    }

    if (sectionId === 'sandhi') {
      return SANDHI_PUZZLES.filter((p) => lessonId === 'all' || p.sandhiType === lessonId)
        .filter((p) =>
          matchesSearch(
            `${p.partA.devanagari} ${p.partB.devanagari} ${p.result.devanagari} ${p.result.english}`,
          ),
        )
        .map((p, idx) => ({
          id: p.id,
          label: `#${idx + 1}: ${p.partA.devanagari} + ${p.partB.devanagari} = ${p.result.devanagari}`,
          sublabel: p.result.english,
          kind: 'sandhi' as const,
          sandhi: p,
          optionsSummary:
            sandhiMode === 'fuse'
              ? [
                  { id: 'res', label: 'A', text: p.result.devanagari, isCorrect: true },
                  ...p.distractors.map((d, di) => ({
                    id: `d-${di}`,
                    label: OPTION_LETTERS[di + 1] || String(di + 2),
                    text: d.devanagari,
                    isCorrect: false,
                  })),
                ]
              : sandhiMode === 'missing'
                ? [
                    { id: 'pb', label: 'A', text: p.partB.devanagari, isCorrect: true },
                    ...p.missingDistractors.map((d, di) => ({
                      id: `md-${di}`,
                      label: OPTION_LETTERS[di + 1] || String(di + 2),
                      text: d.devanagari,
                      isCorrect: false,
                    })),
                  ]
                : PANINI_SUTRAS.slice(0, 4).map((s, si) => ({
                    id: s.id,
                    label: OPTION_LETTERS[si] || String(si + 1),
                    text: s.sutraDevanagari,
                    isCorrect: s.id === p.sandhiType,
                  })),
        }));
    }

    if (sectionId === 'arcade') {
      const gId = (lessonId as GameId) || 'manduka-hop';
      if (gId === 'sandhi-lab') {
        return SANDHI_PUZZLES.filter((p) =>
          matchesSearch(`${p.partA.devanagari} ${p.partB.devanagari} ${p.result.devanagari}`),
        ).map((p, idx) => ({
          id: `arcade-sandhi-${p.id}`,
          label: `#${idx + 1}: ${p.partA.devanagari} + ${p.partB.devanagari}`,
          sublabel: p.result.devanagari,
          kind: 'arcade' as const,
          gameId: gId,
          sandhi: p,
        }));
      }
      return SANSKRIT_WORDS.filter((w) =>
        matchesSearch(`${w.devanagari} ${w.iast} ${w.english} ${w.category}`),
      ).map((w, idx) => ({
        id: `arcade-${gId}-${w.id}`,
        label: `#${idx + 1}: ${w.devanagari} — ${w.english}`,
        sublabel: w.category,
        kind: 'arcade' as const,
        gameId: gId,
        word: w,
      }));
    }

    if (sectionId === 'numbers') {
      const bucket = NUMBER_RANGE_BUCKETS.find((b) => b.id === lessonId);
      return SANSKRIT_NUMBER_WORDS.filter((w) => {
        if (!bucket) return true;
        return typeof w.numericValue === 'number' && w.numericValue >= bucket.minValue && w.numericValue <= bucket.maxValue;
      })
        .filter((w) =>
          matchesSearch(`${w.numericValue} ${w.devanagariNumeral || ''} ${w.devanagari} ${w.iast} ${w.english}`),
        )
        .map((w) => ({
          id: w.id,
          label: `${w.numericValue ?? ''} (${w.devanagariNumeral ?? ''}): ${w.devanagari}`,
          sublabel: w.iast,
          kind: 'numbers' as const,
          word: w,
        }));
    }

    if (sectionId === 'kriyapada') {
      return KRIYAPADA_WORDS.filter((w) =>
        matchesSearch(`${w.devanagari} ${w.iast} ${w.english} ${w.dhatu || ''}`),
      ).map((w, idx) => ({
        id: w.id,
        label: `#${idx + 1}: ${w.devanagari} — ${w.english}`,
        sublabel: w.dhatu ? `धातुः: ${w.dhatu}` : w.iast,
        kind: 'kriyapada' as const,
        word: w,
      }));
    }

    return [];
  }, [sectionId, lessonId, abhyasaItems, searchQuery, sandhiMode]);

  const safeIndex = Math.min(Math.max(0, questionIndex), Math.max(0, entries.length - 1));
  const activeEntry = entries[safeIndex] || null;

  useEffect(() => {
    setSelectedTestOption(null);
    setFocusedOptionIndex(null);
  }, [activeEntry?.id]);

  // Collect image URLs & audio texts for the active item to send to the backend inspector
  const activeAssetPayload = useMemo(() => {
    const imageUrls: string[] = [];
    const audioTexts: Array<{ text: string; kind: string; itemKey?: string; label: string }> = [];
    if (!activeEntry) return { imageUrls, audioTexts };

    const pushImg = (u?: string) => {
      if (u && !imageUrls.includes(u)) imageUrls.push(u);
    };

    if (activeEntry.kind === 'abhyasa' && activeEntry.abhyasaQuestion && activeEntry.abhyasaExercise) {
      const q = activeEntry.abhyasaQuestion;
      const exId = activeEntry.abhyasaExercise.id;
      pushImg(q.questionMedia?.url);
      audioTexts.push({
        text: q.audioText || q.questionSentence,
        kind: 'sanskrit',
        itemKey: `abhyasa:${exId}:${q.id}:question`,
        label: `Question Audio (${q.questionSentence})`,
      });
      if (q.instructionEn) {
        audioTexts.push({
          text: q.instructionEn,
          kind: 'english',
          label: 'Instruction (EN)',
        });
      }
      q.options.forEach((opt, idx) => {
        pushImg(opt.media?.url);
        audioTexts.push({
          text: opt.sentence,
          kind: 'sanskrit',
          itemKey: `abhyasa:${exId}:${q.id}:opt:${opt.id}`,
          label: `Option ${OPTION_LETTERS[idx] || idx + 1} (${opt.sentence})`,
        });
      });
    } else if (activeEntry.word) {
      const w = activeEntry.word;
      const animPath = getVocabAnimationAssetPath(w.id);
      if (animPath) pushImg(animPath);
      audioTexts.push({
        text: w.devanagari,
        kind: 'sanskrit',
        itemKey: `word:${w.id}`,
        label: `Word Audio (${w.devanagari})`,
      });
    } else if (activeEntry.vachana) {
      const p = activeEntry.vachana;
      audioTexts.push(
        { text: p.singularDevanagari, kind: 'sanskrit', label: `Singular (${p.singularDevanagari})` },
        { text: p.pluralDevanagari, kind: 'sanskrit', label: `Plural (${p.pluralDevanagari})` },
      );
    } else if (activeEntry.sandhi) {
      const s = activeEntry.sandhi;
      audioTexts.push(
        { text: s.partA.devanagari, kind: 'sanskrit', label: `Part A (${s.partA.devanagari})` },
        { text: s.partB.devanagari, kind: 'sanskrit', label: `Part B (${s.partB.devanagari})` },
        { text: s.result.devanagari, kind: 'sanskrit', label: `Result (${s.result.devanagari})` },
      );
    }

    return { imageUrls, audioTexts };
  }, [activeEntry]);

  // Run read-only backend asset mapping inspection whenever active item changes
  const runInspectActive = useCallback(async () => {
    if (!activeEntry) {
      setImageResults([]);
      setAudioResults([]);
      return;
    }
    setInspectLoading(true);
    setInspectError(null);
    try {
      const res = await fetch('/api/dev/preview/inspect-assets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify(activeAssetPayload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Inspection failed (${res.status}).`);
      }
      const data = await res.json();
      setImageResults(Array.isArray(data.images) ? data.images : []);
      setAudioResults(Array.isArray(data.audio) ? data.audio : []);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Unable to inspect assets.');
    } finally {
      setInspectLoading(false);
    }
  }, [activeEntry, activeAssetPayload, authHeaders]);

  useEffect(() => {
    if (showInspector) {
      void runInspectActive();
    }
  }, [runInspectActive, showInspector]);

  // Scan ALL items in the active lesson (chunked cleanly to stay within 80 items per request)
  const runLessonScan = useCallback(async () => {
    if (entries.length === 0) return;
    setLessonScanLoading(true);
    setLessonScanSummary(null);
    try {
      const allImgUrls = new Set<string>();
      const allAudioItems: Array<{ text: string; kind: string; itemKey?: string; label: string }> = [];
      const seenAudio = new Set<string>();

      for (const e of entries) {
        if (e.kind === 'abhyasa' && e.abhyasaQuestion && e.abhyasaExercise) {
          if (e.abhyasaQuestion.questionMedia?.url) allImgUrls.add(e.abhyasaQuestion.questionMedia.url);
          const qt = (e.abhyasaQuestion.audioText || e.abhyasaQuestion.questionSentence).trim();
          if (qt && !seenAudio.has(qt)) {
            seenAudio.add(qt);
            allAudioItems.push({ text: qt, kind: 'sanskrit', label: qt });
          }
          for (const opt of e.abhyasaQuestion.options) {
            if (opt.media?.url) allImgUrls.add(opt.media.url);
            const ot = opt.sentence.trim();
            if (ot && !seenAudio.has(ot)) {
              seenAudio.add(ot);
              allAudioItems.push({ text: ot, kind: 'sanskrit', label: ot });
            }
          }
        } else if (e.word) {
          const ap = getVocabAnimationAssetPath(e.word.id);
          if (ap) allImgUrls.add(ap);
          if (!seenAudio.has(e.word.devanagari)) {
            seenAudio.add(e.word.devanagari);
            allAudioItems.push({ text: e.word.devanagari, kind: 'sanskrit', label: e.word.devanagari });
          }
        } else if (e.vachana) {
          for (const t of [e.vachana.singularDevanagari, e.vachana.pluralDevanagari]) {
            if (!seenAudio.has(t)) {
              seenAudio.add(t);
              allAudioItems.push({ text: t, kind: 'sanskrit', label: t });
            }
          }
        } else if (e.sandhi) {
          for (const t of [e.sandhi.partA.devanagari, e.sandhi.partB.devanagari, e.sandhi.result.devanagari]) {
            if (!seenAudio.has(t)) {
              seenAudio.add(t);
              allAudioItems.push({ text: t, kind: 'sanskrit', label: t });
            }
          }
        }
      }

      const imgArr = [...allImgUrls];
      const maxChunks = Math.max(Math.ceil(imgArr.length / 75), Math.ceil(allAudioItems.length / 75), 1);

      let animWebp = 0, staticOrOther = 0, missing = 0, invalid = 0;
      let mappedAudio = 0, missingAudio = 0;

      for (let i = 0; i < maxChunks; i++) {
        const res = await fetch('/api/dev/preview/inspect-assets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({
            imageUrls: imgArr.slice(i * 75, (i + 1) * 75),
            audioTexts: allAudioItems.slice(i * 75, (i + 1) * 75),
          }),
        });
        if (!res.ok) continue;
        const data = await res.json();
        for (const r of (data.images || []) as ImageInspectionResult[]) {
          if (r.status === 'ok-animated-webp') animWebp++;
          else if (r.status === 'missing') missing++;
          else if (r.status === 'invalid') invalid++;
          else staticOrOther++;
        }
        for (const a of (data.audio || []) as AudioInspectionResult[]) {
          if (a.status === 'missing') missingAudio++;
          else mappedAudio++;
        }
      }

      setLessonScanSummary({
        totalImages: imgArr.length,
        animWebp,
        staticOrOther,
        missing,
        invalid,
        totalAudio: allAudioItems.length,
        mappedAudio,
        missingAudio,
      });
    } finally {
      setLessonScanLoading(false);
    }
  }, [entries, authHeaders]);

  const goPrev = useCallback(() => {
    if (entries.length === 0) return;
    setQuestionIndex((prev) => (prev <= 0 ? entries.length - 1 : prev - 1));
  }, [entries.length]);

  const goNext = useCallback(() => {
    if (entries.length === 0) return;
    setQuestionIndex((prev) => (prev >= entries.length - 1 ? 0 : prev + 1));
  }, [entries.length]);

  // Keyboard navigation (Left/Right arrows when not focused inside an input/select)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goPrev, goNext]);

  const activeImageStatusByUrl = useMemo(() => {
    const m = new Map<string, ImageInspectionResult>();
    for (const r of imageResults) m.set(r.url, r);
    return m;
  }, [imageResults]);

  const renderAssetBadge = (result?: ImageInspectionResult) => {
    if (!result) return null;
    if (result.status === 'ok-animated-webp') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-bold">
          <CheckCircle2 className="w-3 h-3" />
          Animated WebP · {result.frameCount}f · {formatBytes(result.sizeBytes)}
        </span>
      );
    }
    if (result.status === 'static-webp') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[11px] font-bold">
          <AlertTriangle className="w-3 h-3" />
          Static WebP · {formatBytes(result.sizeBytes)}
        </span>
      );
    }
    if (result.status === 'ok-image' || result.status === 'ok-video') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 text-[11px] font-bold">
          <FileImage className="w-3 h-3" />
          {result.note} · {formatBytes(result.sizeBytes)}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 text-[11px] font-bold">
        <XCircle className="w-3 h-3" />
        {result.note}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header + Read-Only Guarantee Banner */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="w-5 h-5 text-[#007AFF]" />
              Preview Question — All ShabdaFun Sections
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Jump straight to any section, lesson, question, or answer option without unlocking previous steps.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRevealAnswer((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                revealAnswer
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-700 dark:text-emerald-300'
                  : 'bg-white border-slate-300 text-slate-700 dark:bg-[#2C2C2E] dark:border-white/15 dark:text-zinc-200'
              }`}
            >
              {revealAnswer ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {revealAnswer ? 'Hide Answer' : 'Reveal Answer'}
            </button>
            <button
              type="button"
              onClick={() => setShowInspector((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                showInspector
                  ? 'bg-sky-50 border-sky-300 text-sky-800 dark:bg-sky-950/40 dark:border-sky-700 dark:text-sky-300'
                  : 'bg-white border-slate-300 text-slate-700 dark:bg-[#2C2C2E] dark:border-white/15 dark:text-zinc-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {showInspector ? 'Inspector On' : 'Inspector Off'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs font-semibold text-amber-900 dark:text-amber-200">
          <ShieldCheck className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          Read-only developer preview: testing answers, images, or audio here never modifies student scores, stars, progress, achievements, or leaderboard records.
        </div>

        {/* Selector Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <label className="block space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              Section
            </span>
            <select
              value={sectionId}
              onChange={(e) => {
                setSectionId(e.target.value as PreviewSectionId);
                setQuestionIndex(0);
                setSearchQuery('');
                setLessonScanSummary(null);
              }}
              aria-label="Select ShabdaFun Section"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-900 dark:text-white"
            >
              {SECTION_META.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.label} ({sec.sanskrit})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              Lesson / Category / Game
            </span>
            <select
              value={lessonId}
              onChange={(e) => {
                setLessonId(e.target.value);
                setQuestionIndex(0);
                setLessonScanSummary(null);
              }}
              aria-label="Select Lesson or Category"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-900 dark:text-white"
            >
              {lessonOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} ({opt.count}){opt.badge ? ` [${opt.badge}]` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              Question / Item ({entries.length})
            </span>
            <select
              value={safeIndex}
              onChange={(e) => setQuestionIndex(Number(e.target.value))}
              aria-label="Select Question Number"
              disabled={entries.length === 0}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-900 dark:text-white"
            >
              {entries.length === 0 ? (
                <option value={0}>No items match</option>
              ) : (
                entries.map((e, i) => (
                  <option key={e.id} value={i}>
                    {e.label.length > 60 ? `${e.label.slice(0, 60)}…` : e.label}
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
              {activeEntry?.optionsSummary ? 'Jump to Answer Option' : 'Filter Items'}
            </span>
            {activeEntry?.optionsSummary ? (
              <select
                value={focusedOptionIndex ?? ''}
                onChange={(e) => setFocusedOptionIndex(e.target.value === '' ? null : Number(e.target.value))}
                aria-label="Jump to Answer Option"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="">All Options ({activeEntry.optionsSummary.length})</option>
                {activeEntry.optionsSummary.map((opt, idx) => (
                  <option key={opt.id} value={idx}>
                    Option {opt.label}: {opt.text}
                  </option>
                ))}
              </select>
            ) : (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setQuestionIndex(0);
                  }}
                  placeholder="Search Sanskrit / English…"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-medium text-slate-900 dark:text-white"
                />
              </div>
            )}
          </label>
        </div>

        {/* Optional search + Sandhi mode + Prev/Next Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={entries.length <= 1}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] text-xs font-extrabold text-slate-800 dark:text-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous Question
            </button>
            <span className="text-xs font-bold text-slate-600 dark:text-zinc-300 tabular-nums px-1.5">
              {entries.length > 0 ? `${safeIndex + 1} / ${entries.length}` : '0 / 0'}
            </span>
            <button
              type="button"
              onClick={goNext}
              disabled={entries.length <= 1}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#007AFF] hover:bg-blue-600 text-xs font-extrabold text-white disabled:opacity-40 cursor-pointer"
            >
              Next Question
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sectionId === 'sandhi' && (
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/15 overflow-hidden text-[11px] font-bold">
                {(['fuse', 'missing', 'identify-sutra'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSandhiMode(m)}
                    className={`px-2.5 py-1.5 cursor-pointer ${
                      sandhiMode === m
                        ? 'bg-[#007AFF] text-white'
                        : 'bg-white dark:bg-[#2C2C2E] text-slate-700 dark:text-zinc-300'
                    }`}
                  >
                    {m === 'fuse' ? 'Fuse' : m === 'missing' ? 'Missing' : 'Sūtra'}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => void runLessonScan()}
              disabled={lessonScanLoading || entries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-800 dark:text-zinc-100 disabled:opacity-50 cursor-pointer"
            >
              {lessonScanLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Layers className="w-3.5 h-3.5 text-[#007AFF]" />
              )}
              Audit Entire Lesson Assets
            </button>
          </div>
        </div>

        {/* Whole-lesson batch scan summary */}
        {lessonScanSummary && (
          <div className="flex flex-wrap items-center gap-3 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#2C2C2E] border border-slate-200 dark:border-white/10 text-xs font-bold">
            <span className="text-slate-600 dark:text-zinc-300">
              Images: <strong className="text-slate-900 dark:text-white">{lessonScanSummary.totalImages}</strong>
            </span>
            <span className="text-emerald-700 dark:text-emerald-300">
              Animated WebP: {lessonScanSummary.animWebp}
            </span>
            {lessonScanSummary.staticOrOther > 0 && (
              <span className="text-amber-700 dark:text-amber-300">
                Static/Other: {lessonScanSummary.staticOrOther}
              </span>
            )}
            <span className={lessonScanSummary.missing > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}>
              Missing Images: {lessonScanSummary.missing}
            </span>
            {lessonScanSummary.invalid > 0 && (
              <span className="text-rose-700 dark:text-rose-300">Invalid: {lessonScanSummary.invalid}</span>
            )}
            <span className="text-slate-400">|</span>
            <span className="text-emerald-700 dark:text-emerald-300">
              Mapped Audio: {lessonScanSummary.mappedAudio}/{lessonScanSummary.totalAudio}
            </span>
            {lessonScanSummary.missingAudio > 0 && (
              <span className="text-amber-700 dark:text-amber-300">
                Missing Audio: {lessonScanSummary.missingAudio}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Main Preview Stage */}
      {sectionId === 'abhyasa' && abhyasaLoading ? (
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-12 flex items-center justify-center gap-2 text-sm font-bold text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#007AFF]" />
          Loading all Abhyāsa lessons…
        </div>
      ) : abhyasaError && sectionId === 'abhyasa' ? (
        <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl p-5 flex items-center justify-between gap-3 text-sm font-bold text-rose-800 dark:text-rose-200">
          <span>{abhyasaError}</span>
          <button
            type="button"
            onClick={() => void loadAbhyasa()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      ) : !activeEntry ? (
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-10 text-center text-sm font-bold text-slate-500">
          No items found for this selection.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {/* Student View Preview Card */}
          <div className="bg-[#FFF9ED] dark:bg-[#1C1C1E] border-2 border-amber-200 dark:border-white/15 rounded-2xl p-4 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200/70 dark:border-white/10">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-black uppercase tracking-wide">
                  <Sparkles className="w-3 h-3" />
                  Student View
                </span>
                <span className="text-xs font-extrabold text-slate-700 dark:text-zinc-300">
                  {activeEntry.label}
                </span>
              </div>
              {activeEntry.abhyasaExercise && (
                <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                  Lesson ID: {activeEntry.abhyasaExercise.id} · Status: {activeEntry.abhyasaExercise.status}
                </span>
              )}
            </div>

            {/* 1. ABHYĀSA EXACT STUDENT PREVIEW */}
            {activeEntry.kind === 'abhyasa' && activeEntry.abhyasaQuestion && (
              <div className="space-y-5">
                <div className="bg-white dark:bg-[#2C2C2E] border border-amber-200 dark:border-white/10 rounded-2xl p-4 space-y-4">
                  <div className="max-w-xl mx-auto aspect-video rounded-xl overflow-hidden border border-amber-100 dark:border-white/10 bg-amber-50/50">
                    <AbhyasaMediaPlayer media={activeEntry.abhyasaQuestion.questionMedia} />
                  </div>
                  <div className="text-center space-y-1.5">
                    <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-sanskrit">
                      {activeEntry.abhyasaQuestion.questionSentence}
                    </div>
                    {activeEntry.abhyasaQuestion.questionIast && (
                      <div className="text-sm font-semibold text-amber-800/80 dark:text-amber-300/90">
                        {activeEntry.abhyasaQuestion.questionIast}
                      </div>
                    )}
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 max-w-2xl mx-auto">
                      {activeEntry.abhyasaQuestion.instructionEn}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          speakSanskrit(
                            activeEntry.abhyasaQuestion!.audioText ||
                              activeEntry.abhyasaQuestion!.questionSentence,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                        Play Sanskrit Question
                      </button>
                      {activeEntry.abhyasaQuestion.instructionEn && (
                        <button
                          type="button"
                          onClick={() =>
                            speakInstruction(activeEntry.abhyasaQuestion!.instructionEn || '')
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#3A3A3C] text-slate-800 dark:text-white text-xs font-extrabold cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                          Play Instruction
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Answer Options Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {activeEntry.abhyasaQuestion.options.map((opt, oi) => {
                    const isCorrect = oi === activeEntry.abhyasaQuestion!.correctIndex;
                    const isPicked = selectedTestOption === oi;
                    const isFocused = focusedOptionIndex === oi;
                    const showGreen = (revealAnswer && isCorrect) || (isPicked && isCorrect);
                    const showRed = isPicked && !isCorrect;
                    return (
                      <div
                        key={opt.id}
                        onClick={() => setSelectedTestOption(oi)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedTestOption(oi);
                          }
                        }}
                        className={`rounded-2xl border-2 overflow-hidden bg-white dark:bg-[#2C2C2E] transition-all cursor-pointer ${
                          showGreen
                            ? 'border-emerald-500 ring-2 ring-emerald-200 dark:ring-emerald-900'
                            : showRed
                              ? 'border-rose-500 ring-2 ring-rose-200 dark:ring-rose-900'
                              : isFocused
                                ? 'border-[#007AFF] ring-2 ring-sky-200 dark:ring-sky-900'
                                : 'border-amber-200/80 dark:border-white/10 hover:border-amber-400'
                        }`}
                      >
                        <div className="relative aspect-video bg-amber-50/40 dark:bg-zinc-900 overflow-hidden">
                          <AbhyasaMediaPlayer media={opt.media} compact />
                          <span className="absolute top-2.5 left-2.5 w-7 h-7 rounded-lg bg-white/95 text-slate-900 text-xs font-black flex items-center justify-center shadow">
                            {OPTION_LETTERS[oi] || oi + 1}
                          </span>
                          {(revealAnswer && isCorrect) && (
                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black uppercase">
                              Correct
                            </span>
                          )}
                        </div>
                        <div className="p-3.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-lg font-extrabold text-slate-900 dark:text-white font-sanskrit truncate">
                              {opt.sentence}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-zinc-300 truncate">
                              {opt.iast}
                            </div>
                            {(revealAnswer || isPicked) && opt.englishHint && (
                              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">
                                {opt.englishHint}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakSanskrit(opt.sentence);
                            }}
                            aria-label={`Play option ${OPTION_LETTERS[oi]}`}
                            className="w-10 h-10 shrink-0 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 flex items-center justify-center cursor-pointer"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {(revealAnswer || selectedTestOption !== null) && activeEntry.abhyasaQuestion.grammarNote && (
                  <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    <strong>Grammar Note:</strong> {activeEntry.abhyasaQuestion.grammarNote}
                  </div>
                )}
              </div>
            )}

            {/* 2. WORDBOOK / NUMBERS / KRIYĀPADA FLASHCARD PREVIEW */}
            {(activeEntry.kind === 'wordbook' ||
              activeEntry.kind === 'numbers' ||
              activeEntry.kind === 'kriyapada') &&
              activeEntry.word && (
                <div className="bg-white dark:bg-[#2C2C2E] border border-amber-200 dark:border-white/10 rounded-2xl p-6 max-w-xl mx-auto text-center space-y-4">
                  <div className="w-44 h-44 mx-auto rounded-2xl overflow-hidden bg-amber-50 dark:bg-zinc-900 border border-amber-200/70 dark:border-white/10 flex items-center justify-center">
                    <WordVisual word={activeEntry.word} size="card" eager />
                  </div>
                  {activeEntry.word.numericValue !== undefined && (
                    <div className="text-sm font-black text-amber-700 dark:text-amber-300">
                      {activeEntry.word.numericValue} · {activeEntry.word.devanagariNumeral}
                    </div>
                  )}
                  <div className="text-4xl font-extrabold text-slate-900 dark:text-white font-sanskrit">
                    {activeEntry.word.devanagari}
                  </div>
                  <div className="text-base font-semibold text-amber-800 dark:text-amber-300">
                    {activeEntry.word.iast}
                  </div>
                  <div className="text-lg font-bold text-slate-800 dark:text-zinc-100">
                    {activeEntry.word.english}
                  </div>
                  {activeEntry.word.syllables?.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                      {activeEntry.word.syllables.map((s, idx) => (
                        <span
                          key={`${s.dev}-${idx}`}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 text-xs font-bold"
                        >
                          {s.dev} ({s.rom})
                        </span>
                      ))}
                    </div>
                  )}
                  {activeEntry.word.funFact && (
                    <p className="text-xs text-slate-600 dark:text-zinc-300 max-w-md mx-auto">
                      {activeEntry.word.funFact}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => speakSanskrit(activeEntry.word!.devanagari)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    Play Word Audio
                  </button>
                </div>
              )}

            {/* 3. VACHANA PAIR PREVIEW */}
            {activeEntry.kind === 'vachana' && activeEntry.vachana && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto">
                {[
                  {
                    badge: 'एकवचनम् (Singular)',
                    dev: activeEntry.vachana.singularDevanagari,
                    iast: activeEntry.vachana.singularIast,
                    eng: activeEntry.vachana.singularEnglish,
                  },
                  {
                    badge: 'बहुवचनम् (Plural)',
                    dev: activeEntry.vachana.pluralDevanagari,
                    iast: activeEntry.vachana.pluralIast,
                    eng: activeEntry.vachana.pluralEnglish,
                  },
                ].map((side) => (
                  <div
                    key={side.badge}
                    className="bg-white dark:bg-[#2C2C2E] border border-amber-200 dark:border-white/10 rounded-2xl p-5 text-center space-y-2.5"
                  >
                    <div className="text-xs font-black uppercase text-amber-700 dark:text-amber-300">
                      {side.badge}
                    </div>
                    <div className="text-4xl">{activeEntry.vachana!.emoji}</div>
                    <div className="text-3xl font-extrabold text-slate-900 dark:text-white font-sanskrit">
                      {side.dev}
                    </div>
                    <div className="text-sm font-semibold text-slate-600 dark:text-zinc-300">
                      {side.iast}
                    </div>
                    <div className="text-sm font-bold text-slate-800 dark:text-zinc-100">
                      {side.eng}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakSanskrit(side.dev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> Play Audio
                    </button>
                  </div>
                ))}
                <div className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-amber-100/70 dark:bg-amber-950/30 text-xs font-semibold text-amber-900 dark:text-amber-200 text-center">
                  {activeEntry.vachana.gender} — {activeEntry.vachana.grammarTip}
                </div>
              </div>
            )}

            {/* 4. SANDHI LAB PUZZLE PREVIEW */}
            {activeEntry.kind === 'sandhi' && activeEntry.sandhi && (
              <div className="bg-white dark:bg-[#2C2C2E] border border-amber-200 dark:border-white/10 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-center gap-3 text-center">
                  <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-zinc-900 border border-amber-200 dark:border-white/10">
                    <div className="text-2xl font-extrabold font-sanskrit text-slate-900 dark:text-white">
                      {activeEntry.sandhi.partA.devanagari}
                    </div>
                    <div className="text-xs text-slate-500">{activeEntry.sandhi.partA.english}</div>
                  </div>
                  <span className="text-2xl font-black text-amber-600">+</span>
                  <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-zinc-900 border border-amber-200 dark:border-white/10">
                    <div className="text-2xl font-extrabold font-sanskrit text-slate-900 dark:text-white">
                      {sandhiMode === 'missing' && !revealAnswer
                        ? '？'
                        : activeEntry.sandhi.partB.devanagari}
                    </div>
                    <div className="text-xs text-slate-500">
                      {sandhiMode === 'missing' && !revealAnswer ? 'Missing part' : activeEntry.sandhi.partB.english}
                    </div>
                  </div>
                  <span className="text-2xl font-black text-amber-600">=</span>
                  <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
                    <div className="text-2xl font-extrabold font-sanskrit text-emerald-900 dark:text-emerald-200">
                      {sandhiMode === 'fuse' && !revealAnswer ? '？' : activeEntry.sandhi.result.devanagari}
                    </div>
                    <div className="text-xs text-emerald-700 dark:text-emerald-300">
                      {activeEntry.sandhi.result.english}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(activeEntry.optionsSummary || []).map((opt, oi) => {
                    const isPicked = selectedTestOption === oi;
                    const showGreen = (revealAnswer && opt.isCorrect) || (isPicked && opt.isCorrect);
                    const showRed = isPicked && !opt.isCorrect;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedTestOption(oi)}
                        className={`p-3 rounded-xl border-2 text-left flex items-center justify-between gap-2 cursor-pointer ${
                          showGreen
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                            : showRed
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40'
                              : focusedOptionIndex === oi
                                ? 'border-[#007AFF] bg-sky-50 dark:bg-sky-950/30'
                                : 'border-slate-200 dark:border-white/10 hover:border-amber-400'
                        }`}
                      >
                        <span className="text-sm font-extrabold font-sanskrit text-slate-900 dark:text-white">
                          {opt.label}. {opt.text}
                        </span>
                        {revealAnswer && opt.isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakSanskrit(activeEntry.sandhi!.partA.devanagari)}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Part A
                  </button>
                  <button
                    type="button"
                    onClick={() => speakSanskrit(activeEntry.sandhi!.partB.devanagari)}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Part B
                  </button>
                  <button
                    type="button"
                    onClick={() => speakSanskrit(activeEntry.sandhi!.result.devanagari)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Result
                  </button>
                </div>

                <div className="text-xs text-slate-600 dark:text-zinc-300 text-center">
                  <strong>Rule Hint:</strong> {activeEntry.sandhi.ruleHint}
                </div>
              </div>
            )}

            {/* 5. ARCADE GAME PROMPT PREVIEW (ALL 6 GAMES) */}
            {activeEntry.kind === 'arcade' && (
              <div className="bg-white dark:bg-[#2C2C2E] border border-amber-200 dark:border-white/10 rounded-2xl p-6 max-w-2xl mx-auto space-y-4">
                <div className="flex items-center justify-center gap-2 text-xs font-black uppercase text-violet-700 dark:text-violet-300">
                  <Gamepad2 className="w-4 h-4" />
                  {GAME_CATALOG.find((g) => g.id === activeEntry.gameId)?.title} Preview
                </div>
                {activeEntry.word && (
                  <div className="text-center space-y-3">
                    <div className="w-36 h-36 mx-auto rounded-2xl overflow-hidden bg-amber-50 dark:bg-zinc-900 border border-amber-200/70">
                      <WordVisual word={activeEntry.word} size="card" eager />
                    </div>
                    <div className="text-3xl font-extrabold font-sanskrit text-slate-900 dark:text-white">
                      {activeEntry.word.devanagari}
                    </div>
                    <div className="text-sm font-semibold text-slate-600 dark:text-zinc-300">
                      {activeEntry.word.iast} — {activeEntry.word.english}
                    </div>
                    {activeEntry.word.syllables?.length > 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {activeEntry.word.syllables.map((s, idx) => (
                          <span
                            key={`${s.dev}-${idx}`}
                            className="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-sm font-black text-emerald-900 dark:text-emerald-200"
                          >
                            {s.dev}
                          </span>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => speakSanskrit(activeEntry.word!.devanagari)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" /> Play Target Audio
                    </button>
                  </div>
                )}
                {activeEntry.sandhi && (
                  <div className="text-center space-y-2">
                    <div className="text-2xl font-extrabold font-sanskrit text-slate-900 dark:text-white">
                      {activeEntry.sandhi.partA.devanagari} + {activeEntry.sandhi.partB.devanagari} ={' '}
                      {revealAnswer ? activeEntry.sandhi.result.devanagari : '？'}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-zinc-300">
                      {activeEntry.sandhi.ruleHint}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakSanskrit(activeEntry.sandhi!.result.devanagari)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" /> Play Sandhi Result
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live Asset & Audio Mapping Inspector */}
          {showInspector && (
            <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#007AFF]" />
                  Live Media, Animated WebP &amp; Audio Mapping Inspector
                </h3>
                <button
                  type="button"
                  onClick={() => void runInspectActive()}
                  disabled={inspectLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 text-[11px] font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${inspectLoading ? 'animate-spin' : ''}`} />
                  Re-check
                </button>
              </div>

              {inspectError && (
                <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {inspectError}
                </div>
              )}

              {/* Image & Animated WebP Mapping Table */}
              <div className="space-y-2">
                <div className="text-[11px] font-extrabold text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <FileImage className="w-3.5 h-3.5" />
                  Images &amp; Animated WebPs ({imageResults.length})
                </div>
                {imageResults.length === 0 ? (
                  <div className="text-xs text-slate-500 dark:text-zinc-400 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#2C2C2E]">
                    No direct image/WebP file paths mapped on this item (uses vector/emoji WordVisual renderer).
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-white/10 rounded-lg border border-slate-200 dark:border-white/10 overflow-hidden">
                    {imageResults.map((img) => (
                      <div
                        key={img.url}
                        className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white dark:bg-[#1C1C1E]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={img.url}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-12 h-8 object-cover rounded border border-slate-200 dark:border-white/10 bg-slate-100 shrink-0"
                          />
                          <code className="text-[11px] text-slate-700 dark:text-zinc-300 truncate max-w-[260px] sm:max-w-md">
                            {img.url}
                          </code>
                        </div>
                        {renderAssetBadge(activeImageStatusByUrl.get(img.url))}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Audio Mapping Table */}
              <div className="space-y-2">
                <div className="text-[11px] font-extrabold text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <FileAudio className="w-3.5 h-3.5" />
                  Audio File Mappings ({audioResults.length})
                </div>
                <div className="divide-y divide-slate-100 dark:divide-white/10 rounded-lg border border-slate-200 dark:border-white/10 overflow-hidden">
                  {audioResults.map((aud, idx) => (
                    <div
                      key={`${aud.label}-${idx}`}
                      className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white dark:bg-[#1C1C1E]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-zinc-100 truncate">
                          {aud.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          {aud.voiceName ? `${aud.voiceName}` : 'No stored audio file found'}
                          {aud.publicUrl ? ` · ${aud.publicUrl}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {aud.status === 'mapped-dev-recording' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            Dev Recording
                          </span>
                        ) : aud.status === 'mapped-stored' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 text-[11px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            Stored Audio{aud.fileSizeBytes ? ` · ${formatBytes(aud.fileSizeBytes)}` : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[11px] font-bold">
                            <AlertTriangle className="w-3 h-3" />
                            Missing
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            aud.label.startsWith('Instruction')
                              ? speakInstruction(aud.text)
                              : speakSanskrit(aud.text)
                          }
                          aria-label={`Test audio for ${aud.label}`}
                          className="w-8 h-8 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
