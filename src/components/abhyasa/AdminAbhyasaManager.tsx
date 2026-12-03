import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  Film,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Sparkles,
} from 'lucide-react';
import type {
  AbhyasaAssetItem,
  AbhyasaBackdropId,
  AbhyasaExercise,
  AbhyasaMediaRef,
  AbhyasaQuestion,
  AbhyasaValidationReport,
  AyanamImportEntry,
} from '../../../shared/abhyasaTypes';
import { MALE_SUBJECTS, FEMALE_SUBJECTS, NEUTER_SUBJECTS } from '../../../shared/abhyasaSeedData';
import { AbhyasaMediaPlayer } from './AbhyasaMediaPlayer';

interface ExerciseWithValidation {
  exercise: AbhyasaExercise;
  validation: AbhyasaValidationReport;
}

interface AdminAbhyasaManagerProps {
  token: string;
  onSessionExpired: () => void;
}

const ALL_SUBJECTS = [
  ...MALE_SUBJECTS.map((s) => ({ ...s, group: 'Masculine (सः / एषः)' })),
  ...FEMALE_SUBJECTS.map((s) => ({ ...s, group: 'Feminine (सा / एषा)' })),
  ...NEUTER_SUBJECTS.map((s) => ({ ...s, group: 'Neuter (तत् / एतत्)' })),
];

const BACKDROP_OPTIONS: AbhyasaBackdropId[] = [
  'garden',
  'courtyard',
  'schoolyard',
  'village',
  'riverside',
  'market',
  'park',
  'classroom',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const idx = raw.indexOf(',');
      resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function makeBlankQuestion(order: number): AbhyasaQuestion {
  return {
    id: `custom-q-${Date.now()}`,
    order,
    questionSentence: 'सः कः?',
    instructionEn: 'Observe the picture and choose the matching Sanskrit sentence.',
    questionMedia: {
      type: 'illustration',
      spatialMode: 'distant',
      subjectId: 'male-balakah',
      settingId: 'garden',
      alt: 'Distant young boy in garden',
    },
    options: [
      {
        id: `opt-${Date.now()}-a`,
        sentence: 'सः बालकः।',
        media: { type: 'illustration', spatialMode: 'portrait', subjectId: 'male-balakah', alt: 'Young boy' },
      },
      {
        id: `opt-${Date.now()}-b`,
        sentence: 'सः वैद्यः।',
        media: { type: 'illustration', spatialMode: 'portrait', subjectId: 'male-vaidyah', alt: 'Doctor' },
      },
      {
        id: `opt-${Date.now()}-c`,
        sentence: 'सः आरक्षकः।',
        media: { type: 'illustration', spatialMode: 'portrait', subjectId: 'male-arakshakah', alt: 'Police officer' },
      },
      {
        id: `opt-${Date.now()}-d`,
        sentence: 'सः शिक्षकः।',
        media: { type: 'illustration', spatialMode: 'portrait', subjectId: 'male-shikshakah', alt: 'Teacher' },
      },
    ],
    correctIndex: 0,
    isSampleTemplate: false,
  };
}

export const AdminAbhyasaManager: React.FC<AdminAbhyasaManagerProps> = ({
  token,
  onSessionExpired,
}) => {
  const [items, setItems] = useState<ExerciseWithValidation[]>([]);
  const [assets, setAssets] = useState<AbhyasaAssetItem[]>([]);
  const [selectedExId, setSelectedExId] = useState<string>('intro-names');
  const [editingQuestion, setEditingQuestion] = useState<AbhyasaQuestion | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Asset upload state
  const [uploadLabel, setUploadLabel] = useState('');
  const [uploadingAsset, setUploadingAsset] = useState(false);

  // Ayanam Importer state (Topics 6 & 7)
  const [ayanamText, setAyanamText] = useState('');
  const [ayanamSourceNote, setAyanamSourceNote] = useState('');

  const authHeaders = useCallback(
    (extra?: Record<string, string>) => ({
      Authorization: `Bearer ${token}`,
      ...extra,
    }),
    [token],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [exRes, assetRes] = await Promise.all([
        fetch('/api/admin/abhyasa/exercises', { headers: authHeaders() }),
        fetch('/api/admin/abhyasa/assets', { headers: authHeaders() }),
      ]);
      if (exRes.status === 401 || assetRes.status === 401) {
        onSessionExpired();
        return;
      }
      if (!exRes.ok || !assetRes.ok) {
        throw new Error('Could not load Abhyāsa exercises.');
      }
      const exJson = (await exRes.json()) as { items: ExerciseWithValidation[] };
      const assetJson = (await assetRes.json()) as { assets: AbhyasaAssetItem[] };
      setItems(exJson.items);
      setAssets(assetJson.assets);
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Load failed.' });
    } finally {
      setLoading(false);
    }
  }, [authHeaders, onSessionExpired]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const current = items.find((i) => i.exercise.id === selectedExId) ?? items[0] ?? null;

  const handleUploadAsset = async (file: File | null, targetSetter?: (asset: AbhyasaAssetItem) => void) => {
    if (!file) return;
    setUploadingAsset(true);
    setNotice(null);
    try {
      const base64Data = await fileToBase64(file);
      const res = await fetch('/api/admin/abhyasa/assets/upload', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          base64Data,
          label: uploadLabel.trim() || file.name,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; asset?: AbhyasaAssetItem; error?: string };
      if (!res.ok || !data.ok || !data.asset) {
        throw new Error(data.error || 'Upload failed.');
      }
      setAssets((prev) => [data.asset!, ...prev.filter((a) => a.filename !== data.asset!.filename)]);
      setUploadLabel('');
      targetSetter?.(data.asset);
      setNotice({ kind: 'success', text: `Uploaded "${data.asset.label}" to reusable Asset Library.` });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Asset upload failed.' });
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleSaveQuestion = async () => {
    if (!current || !editingQuestion) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/abhyasa/exercises/${encodeURIComponent(current.exercise.id)}/questions/${encodeURIComponent(editingQuestion.id)}`,
        {
          method: 'PUT',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ question: editingQuestion }),
        },
      );
      const data = (await res.json()) as {
        ok?: boolean;
        exercise?: AbhyasaExercise;
        validation?: AbhyasaValidationReport;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.exercise || !data.validation) {
        throw new Error(data.error || 'Could not save question.');
      }
      setItems((prev) =>
        prev.map((it) =>
          it.exercise.id === data.exercise!.id
            ? { exercise: data.exercise!, validation: data.validation! }
            : it,
        ),
      );
      setEditingQuestion(null);
      setPreviewOpen(false);
      setNotice({ kind: 'success', text: `Saved Q${editingQuestion.order} cleanly.` });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!current) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/abhyasa/exercises/${encodeURIComponent(current.exercise.id)}/questions/${encodeURIComponent(questionId)}`,
        {
          method: 'DELETE',
          headers: authHeaders(),
        },
      );
      const data = (await res.json()) as {
        ok?: boolean;
        exercise?: AbhyasaExercise;
        validation?: AbhyasaValidationReport;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.exercise || !data.validation) {
        throw new Error(data.error || 'Delete failed.');
      }
      setItems((prev) =>
        prev.map((it) =>
          it.exercise.id === data.exercise!.id
            ? { exercise: data.exercise!, validation: data.validation! }
            : it,
        ),
      );
      setNotice({ kind: 'success', text: 'Question removed.' });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleMoveQuestion = async (index: number, delta: -1 | 1) => {
    if (!current) return;
    const list = [...current.exercise.questions];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    setBusy(true);
    try {
      const res = await fetch(
        `/api/admin/abhyasa/exercises/${encodeURIComponent(current.exercise.id)}/reorder`,
        {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ orderedIds: list.map((q) => q.id) }),
        },
      );
      const data = (await res.json()) as {
        ok?: boolean;
        exercise?: AbhyasaExercise;
        validation?: AbhyasaValidationReport;
      };
      if (res.ok && data.ok && data.exercise && data.validation) {
        setItems((prev) =>
          prev.map((it) =>
            it.exercise.id === data.exercise!.id
              ? { exercise: data.exercise!, validation: data.validation! }
              : it,
          ),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublish = async (publish: boolean) => {
    if (!current) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/abhyasa/exercises/${encodeURIComponent(current.exercise.id)}/publish`,
        {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ publish }),
        },
      );
      const data = (await res.json()) as {
        ok?: boolean;
        exercise?: AbhyasaExercise;
        validation?: AbhyasaValidationReport;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.exercise || !data.validation) {
        throw new Error(data.error || 'Could not update publish status.');
      }
      setItems((prev) =>
        prev.map((it) =>
          it.exercise.id === data.exercise!.id
            ? { exercise: data.exercise!, validation: data.validation! }
            : it,
        ),
      );
      setNotice({
        kind: 'success',
        text: publish
          ? `Published "${data.exercise.titleDevanagari}" (all 25 questions passed validation!).`
          : `Moved "${data.exercise.titleDevanagari}" back to Draft.`,
      });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Publish failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleImportAyanam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current) return;
    const entries: AyanamImportEntry[] = ayanamText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split('|').map((p) => p.trim());
        return {
          letter: parts[0] || '',
          wordDevanagari: parts[1] || '',
          meaningEn: parts[2] || '',
          sentenceDevanagari: parts[3] || '',
        };
      })
      .filter((entry) => entry.letter && entry.wordDevanagari);

    if (entries.length < 4) {
      setNotice({
        kind: 'error',
        text: 'Enter at least 4 lines in the format: Letter | Word | Optional Meaning | Optional Complete Sentence.',
      });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/admin/abhyasa/exercises/${encodeURIComponent(current.exercise.id)}/import-ayanam`,
        {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ entries, sourceNote: ayanamSourceNote }),
        },
      );
      const data = (await res.json()) as {
        ok?: boolean;
        exercise?: AbhyasaExercise;
        validation?: AbhyasaValidationReport;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.exercise || !data.validation) {
        throw new Error(data.error || 'Import failed.');
      }
      setItems((prev) =>
        prev.map((it) =>
          it.exercise.id === data.exercise!.id
            ? { exercise: data.exercise!, validation: data.validation! }
            : it,
        ),
      );
      setAyanamText('');
      setNotice({
        kind: 'success',
        text: `Generated 25 visual Ayanam questions for ${data.exercise.titleDevanagari}! Review and click Publish when ready.`,
      });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Import failed.' });
    } finally {
      setBusy(false);
    }
  };

  const renderMediaEditor = (
    label: string,
    media: AbhyasaMediaRef,
    onChange: (next: AbhyasaMediaRef) => void,
  ) => (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-zinc-900/50 p-3 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-slate-700 dark:text-zinc-200">{label}</span>
        <select
          value={media.type}
          onChange={(e) => {
            const type = e.target.value as AbhyasaMediaRef['type'];
            onChange({
              ...media,
              type,
              url: type === 'illustration' ? undefined : media.url || '',
            });
          }}
          className="px-2 py-1 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800 text-slate-800 dark:text-zinc-100"
        >
          <option value="illustration">Built-in 3D Illustration</option>
          <option value="image">Image (Upload / HTTPS URL)</option>
          <option value="video">MP4 Video (Upload / HTTPS URL)</option>
        </select>
      </div>

      {media.type === 'illustration' ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            value={media.spatialMode ?? 'portrait'}
            onChange={(e) =>
              onChange({ ...media, spatialMode: e.target.value as AbhyasaMediaRef['spatialMode'] })
            }
            className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800"
          >
            <option value="distant">Distant Scene (सः/सा/तत्)</option>
            <option value="nearby">Nearby Scene (एषः/एषा/एतत्)</option>
            <option value="portrait">Subject Portrait</option>
            <option value="dialogue">Dialogue Scene</option>
            <option value="letter-card">Akṣara Letter Tile</option>
          </select>

          {media.spatialMode === 'letter-card' ? (
            <input
              type="text"
              value={media.letterGlyph || ''}
              onChange={(e) => onChange({ ...media, letterGlyph: e.target.value })}
              placeholder="Devanagari letter (e.g. क)"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800 font-devanagari"
            />
          ) : (
            <select
              value={media.subjectId || 'male-balakah'}
              onChange={(e) => onChange({ ...media, subjectId: e.target.value })}
              className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800"
            >
              {ALL_SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.devanagari} ({s.english})
                </option>
              ))}
            </select>
          )}

          <select
            value={media.settingId || 'garden'}
            onChange={(e) => onChange({ ...media, settingId: e.target.value as AbhyasaBackdropId })}
            className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800"
          >
            {BACKDROP_OPTIONS.map((b) => (
              <option key={b} value={b}>
                Backdrop: {b}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={media.url || ''}
              onChange={(e) => onChange({ ...media, url: e.target.value })}
              placeholder={
                media.type === 'video'
                  ? 'Upload MP4 or enter https://...mp4'
                  : 'Upload PNG/JPG/WebP or enter https://...'
              }
              className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800"
            />
            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#007AFF] text-white font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload
              <input
                type="file"
                className="hidden"
                accept={media.type === 'video' ? 'video/mp4,.mp4' : 'image/png,image/jpeg,image/webp'}
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  void handleUploadAsset(file, (asset) =>
                    onChange({ ...media, type: asset.mediaType, url: asset.url }),
                  );
                }}
              />
            </label>
          </div>
          {assets.filter((a) => a.mediaType === media.type).length > 0 && (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) onChange({ ...media, url: e.target.value });
              }}
              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800"
            >
              <option value="">Reuse from uploaded Asset Library...</option>
              {assets
                .filter((a) => a.mediaType === media.type)
                .map((a) => (
                  <option key={a.id} value={a.url}>
                    {a.label} ({a.filename})
                  </option>
                ))}
            </select>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {notice && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 border ${
            notice.kind === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 7 Exercise Selector Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {items.map(({ exercise, validation }) => {
          const active = current?.exercise.id === exercise.id;
          return (
            <button
              key={exercise.id}
              type="button"
              onClick={() => {
                setSelectedExId(exercise.id);
                setEditingQuestion(null);
                setPreviewOpen(false);
              }}
              className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                active
                  ? 'bg-sky-50/90 dark:bg-sky-500/15 border-[#007AFF] dark:border-[#0A84FF]'
                  : 'bg-white dark:bg-[#1C1C1E] border-slate-200 dark:border-white/10 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span className="text-slate-500 dark:text-zinc-400">Topic {exercise.number}</span>
                <span
                  className={`px-2 py-0.5 rounded-md ${
                    exercise.status === 'published'
                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                      : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {exercise.status === 'published' ? 'Published' : 'Draft'} · {validation.questionCount}/25
                </span>
              </div>
              <div className="font-devanagari text-sm font-extrabold text-slate-900 dark:text-white mt-1 truncate">
                {exercise.titleDevanagari}
              </div>
            </button>
          );
        })}
      </div>

      {/* Reusable Media Asset Library Bar */}
      <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Reusable Media Asset Library ({assets.length} files stored on disk)
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Upload PNG/JPEG/WebP images (≤ 5 MB) or MP4 videos (≤ 25 MB) once and attach by URL reference across questions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={uploadLabel}
              onChange={(e) => setUploadLabel(e.target.value)}
              placeholder="Optional asset label"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800 text-xs"
            />
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {uploadingAsset ? 'Uploading...' : 'Upload Image / MP4'}
              <input
                type="file"
                className="hidden"
                accept="image/png,image/jpeg,image/webp,video/mp4,.mp4"
                onChange={(e) => void handleUploadAsset(e.target.files?.[0] ?? null)}
              />
            </label>
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {assets.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {assets.slice(0, 12).map((a) => (
              <div
                key={a.id}
                className="shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-white/10 text-xs"
              >
                {a.mediaType === 'video' ? (
                  <Film className="w-4 h-4 text-violet-600 shrink-0" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-sky-600 shrink-0" />
                )}
                <span className="font-semibold max-w-[140px] truncate">{a.label}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Exercise Detail & Validation Panel */}
      {current && (
        <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-white/10">
            <div className="space-y-1">
              <h2 className="font-devanagari text-2xl font-extrabold text-slate-900 dark:text-white">
                {current.exercise.number}. {current.exercise.titleDevanagari}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
                {current.exercise.sourceNote || current.exercise.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {current.exercise.questions.length < 25 && (
                <button
                  type="button"
                  onClick={() =>
                    setEditingQuestion(makeBlankQuestion(current.exercise.questions.length + 1))
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#007AFF] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Question
                </button>
              )}

              <button
                type="button"
                disabled={busy || (current.exercise.status === 'draft' && !current.validation.validForPublish)}
                onClick={() => void handleTogglePublish(current.exercise.status !== 'published')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
                  current.exercise.status === 'published'
                    ? 'bg-slate-200 dark:bg-zinc-700 text-slate-800 dark:text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {current.exercise.status === 'published' ? 'Unpublish to Draft' : 'Publish Exercise'}
              </button>
            </div>
          </div>

          {/* Live Sanskrit & Structural Validation Status */}
          <div
            className={`rounded-xl p-3.5 border text-xs space-y-1.5 ${
              current.validation.validForPublish
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {current.validation.validForPublish ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>
                {current.validation.validForPublish
                  ? `Validation Passed — ${current.validation.questionCount}/25 questions verified (zero Dvivacana, complete sentences, distinct visual options).`
                  : `Validation Required Before Publish (${current.validation.questionCount}/25 questions · ${current.validation.issues.length} issue(s))`}
              </span>
            </div>
            {current.validation.issues.slice(0, 5).map((issue, idx) => (
              <div key={idx} className="pl-6">
                • {issue.message}
              </div>
            ))}
          </div>

          {/* Ayanam Authentic Source Importer for Topics 6 & 7 */}
          {(current.exercise.id === 'akshara-1-2' || current.exercise.id === 'akshara-4-5') && (
            <form
              onSubmit={handleImportAyanam}
              className="rounded-2xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/50 dark:bg-teal-500/10 p-4 space-y-3 text-xs"
            >
              <div className="flex items-center gap-2 font-bold text-teal-900 dark:text-teal-200">
                <Sparkles className="w-4 h-4" />
                Ayanam Textbook Source Importer ({current.exercise.titleDevanagari})
              </div>
              <p className="text-slate-600 dark:text-zinc-300">
                Paste authentic Ayanam lesson letter-word pairs (one per line: <code className="font-mono">अक्षरम् | पदम् | English Meaning | Optional Sentence</code>). This builds all 25 visual questions strictly from your curriculum without inventing textbook content.
              </p>
              <input
                type="text"
                value={ayanamSourceNote}
                onChange={(e) => setAyanamSourceNote(e.target.value)}
                placeholder="Source reference (e.g., Ayanam Level 1 Lessons 1 & 2, edition year)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800"
              />
              <textarea
                rows={4}
                value={ayanamText}
                onChange={(e) => setAyanamText(e.target.value)}
                placeholder={'क | कमलम् | Lotus | कमलम् — क-अक्षरम्।\nग | गृहम् | House | गृहम् — ग-अक्षरम्।'}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800 font-devanagari text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate 25 Visual Ayanam Questions
              </button>
            </form>
          )}

          {/* Question Editor Drawer */}
          {editingQuestion && (
            <div className="rounded-2xl border-2 border-[#007AFF] bg-sky-50/40 dark:bg-sky-500/10 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Editing Question #{editingQuestion.order}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-800 border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {previewOpen ? 'Hide Preview' : 'Preview Question'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingQuestion(null)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {previewOpen && (
                <div className="rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-4 space-y-3">
                  <div className="aspect-[16/9] max-h-[220px] rounded-xl overflow-hidden border border-slate-200 dark:border-white/10">
                    <AbhyasaMediaPlayer media={editingQuestion.questionMedia} />
                  </div>
                  <div className="font-devanagari text-xl font-extrabold text-slate-900 dark:text-white">
                    {editingQuestion.questionSentence}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {editingQuestion.options.map((o, i) => (
                      <div
                        key={o.id}
                        className={`rounded-xl border p-2 space-y-1.5 ${
                          i === editingQuestion.correctIndex
                            ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15'
                            : 'border-slate-200 dark:border-white/10'
                        }`}
                      >
                        <div className="aspect-[16/10] rounded-lg overflow-hidden">
                          <AbhyasaMediaPlayer media={o.media} compact />
                        </div>
                        <div className="font-devanagari text-xs font-bold truncate">{o.sentence}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">Sanskrit Question *</label>
                  <input
                    type="text"
                    value={editingQuestion.questionSentence}
                    onChange={(e) =>
                      setEditingQuestion({ ...editingQuestion, questionSentence: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800 font-devanagari text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Audio Spoken Text Override (Optional)</label>
                  <input
                    type="text"
                    value={editingQuestion.audioText || ''}
                    onChange={(e) =>
                      setEditingQuestion({ ...editingQuestion, audioText: e.target.value })
                    }
                    placeholder="Defaults to Sanskrit question"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800 font-devanagari text-sm"
                  />
                </div>
              </div>

              {renderMediaEditor('Question Media (Image / MP4 Video / Illustration)', editingQuestion.questionMedia, (m) =>
                setEditingQuestion({ ...editingQuestion, questionMedia: m }),
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {editingQuestion.options.map((opt, idx) => (
                  <div
                    key={opt.id}
                    className={`rounded-xl border p-3 space-y-2.5 ${
                      editingQuestion.correctIndex === idx
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-500/10'
                        : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C1E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold">Option {String.fromCharCode(65 + idx)}</span>
                      <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                        <input
                          type="radio"
                          name="correct-opt"
                          checked={editingQuestion.correctIndex === idx}
                          onChange={() =>
                            setEditingQuestion({
                              ...editingQuestion,
                              correctIndex: idx as 0 | 1 | 2 | 3,
                            })
                          }
                        />
                        Correct Answer
                      </label>
                    </div>
                    <input
                      type="text"
                      value={opt.sentence}
                      onChange={(e) => {
                        const nextOpts = [...editingQuestion.options] as AbhyasaQuestion['options'];
                        nextOpts[idx] = { ...opt, sentence: e.target.value };
                        setEditingQuestion({ ...editingQuestion, options: nextOpts });
                      }}
                      placeholder="Complete Sanskrit sentence (e.g. सः बालकः।)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-zinc-800 font-devanagari text-sm"
                    />
                    {renderMediaEditor(`Option ${String.fromCharCode(65 + idx)} Media`, opt.media, (m) => {
                      const nextOpts = [...editingQuestion.options] as AbhyasaQuestion['options'];
                      nextOpts[idx] = { ...opt, media: m };
                      setEditingQuestion({ ...editingQuestion, options: nextOpts });
                    })}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!editingQuestion.isSampleTemplate}
                    onChange={(e) =>
                      setEditingQuestion({ ...editingQuestion, isSampleTemplate: !e.target.checked })
                    }
                  />
                  Mark as verified curriculum question (not a sample placeholder)
                </label>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveQuestion()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Save Question
                </button>
              </div>
            </div>
          )}

          {/* Question List Table */}
          <div className="divide-y divide-slate-100 dark:divide-white/10">
            {current.exercise.questions.map((q, idx) => (
              <div
                key={q.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-800 text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                    {q.order}
                  </span>
                  <div className="w-16 h-10 rounded-lg overflow-hidden border border-slate-200 dark:border-white/10 shrink-0">
                    <AbhyasaMediaPlayer media={q.questionMedia} compact />
                  </div>
                  <div className="min-w-0">
                    <div className="font-devanagari text-sm font-bold text-slate-900 dark:text-white truncate">
                      {q.questionSentence} →{' '}
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {q.options[q.correctIndex]?.sentence}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                      Media: {q.questionMedia.type}
                      {q.isSampleTemplate ? ' · Sample Template' : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0 || busy}
                    onClick={() => void handleMoveQuestion(idx, -1)}
                    aria-label="Move question up"
                    className="p-2 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === current.exercise.questions.length - 1 || busy}
                    onClick={() => void handleMoveQuestion(idx, 1)}
                    aria-label="Move question down"
                    className="p-2 rounded-lg border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQuestion(structuredClone(q));
                      setPreviewOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-[#007AFF] dark:text-[#0A84FF] text-xs font-bold cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteQuestion(q.id)}
                    aria-label="Delete question"
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
