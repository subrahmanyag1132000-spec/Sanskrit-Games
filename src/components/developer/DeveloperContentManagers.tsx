import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Copy,
  Eye,
  FileImage,
  Gamepad2,
  Globe,
  History,
  KeyRound,
  Layers,
  Mic,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Volume2,
} from 'lucide-react';
import type {
  AbhyasaAssetItem,
  AbhyasaExercise,
  AbhyasaValidationReport,
} from '../../../shared/abhyasaTypes';
import type {
  DevAuditEntry,
  DevGameConfig,
  DevModuleId,
  DevSanskritContentItem,
  DevSectionMeta,
  DevSiteSettings,
  SanskritContentCategory,
} from '../../../shared/developerTypes';
import { speakSanskrit } from '../../utils/sound';

export interface ExerciseWithValidation {
  exercise: AbhyasaExercise;
  validation: AbhyasaValidationReport;
}

export interface MediaAssetWithUsage extends AbhyasaAssetItem {
  usageCount: number;
}

export interface DevOverviewData {
  topicsTotal: number;
  topicsPublished: number;
  totalQuestions: number;
  mediaAssetsTotal: number;
  sanskritContentTotal: number;
  gamesEnabled: number;
  gamesTotal: number;
  aiAudio: {
    totalCatalog: number;
    stored: number;
    approved: number;
    voiceId: string;
  };
  devVoice: {
    totalItems: number;
    recorded: number;
    pendingReview: number;
    approved: number;
    publishedMyVoice: number;
  };
  recentAudit: DevAuditEntry[];
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

// ============================================================================
// 1. Dashboard Overview
// ============================================================================

export const DevOverviewView: React.FC<{
  overview: DevOverviewData | null;
  onNavigate: (module: DevModuleId) => void;
  onRefresh: () => void;
  loading: boolean;
}> = ({ overview, onNavigate, onRefresh, loading }) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Developer Control Overview
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Live snapshot of ShabdaFun content, recordings, games, and recent developer actions
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-white/12 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Overview
        </button>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
        <button
          type="button"
          onClick={() => onNavigate('voice-studio')}
          className="text-left bg-white dark:bg-[#1C1C1E] border border-emerald-200 dark:border-emerald-800/60 hover:border-emerald-400 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <Mic className="w-4 h-4" />
            My Voice Published
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-1">
            {overview?.devVoice.publishedMyVoice ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
            {overview?.devVoice.totalItems ?? 0} total recorded clips
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('audio-library')}
          className="text-left bg-white dark:bg-[#1C1C1E] border border-sky-200 dark:border-sky-800/60 hover:border-sky-400 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#007AFF]">
            <Volume2 className="w-4 h-4" />
            Approved AI ({overview?.aiAudio.voiceId ?? 'Aryan (VEXYL)'})
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-1">
            {overview?.aiAudio.approved ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
            {overview?.aiAudio.stored ?? 0} stored on disk · preserved
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('topics')}
          className="text-left bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 hover:border-slate-400 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-zinc-300">
            <Layers className="w-4 h-4 text-indigo-500" />
            Abhyāsa Topics
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-1">
            {overview?.topicsPublished ?? 0}/{overview?.topicsTotal ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
            {overview?.totalQuestions ?? 0} interactive questions
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('games')}
          className="text-left bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 hover:border-slate-400 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-zinc-300">
            <Gamepad2 className="w-4 h-4 text-violet-500" />
            Arcade Games &amp; Media
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-1">
            {overview?.gamesEnabled ?? 0}/{overview?.gamesTotal ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
            {overview?.mediaAssetsTotal ?? 0} media · {overview?.sanskritContentTotal ?? 0} content items
          </div>
        </button>
      </div>

      {/* Quick Actions */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
          Quick Launch
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {(
            [
              { id: 'question-preview', label: 'Preview Question', icon: Eye },
              { id: 'voice-studio', label: 'Record Voice', icon: Mic },
              { id: 'topics', label: 'Manage Topics', icon: Layers },
              { id: 'qa-editor', label: 'Edit Q & A', icon: BookOpen },
              { id: 'media-manager', label: 'Upload Media', icon: FileImage },
              { id: 'site-settings', label: 'Site Settings', icon: Globe },
              { id: 'account-security', label: 'PIN & Security', icon: KeyRound },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#007AFF] hover:bg-sky-50/50 dark:hover:bg-sky-950/30 text-xs font-bold text-slate-800 dark:text-zinc-100 transition-colors cursor-pointer"
              >
                <Icon className="w-4 h-4 text-[#007AFF]" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Audit Activity */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between">
          <div className="text-xs font-extrabold text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
            <History className="w-4 h-4 text-slate-500" />
            Recent Developer Activity
          </div>
          <button
            type="button"
            onClick={() => onNavigate('account-security')}
            className="text-xs font-bold text-[#007AFF] hover:underline cursor-pointer"
          >
            View Full Audit Log
          </button>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-white/10">
          {!overview?.recentAudit?.length ? (
            <div className="p-4 text-xs text-slate-500 dark:text-zinc-400">
              No recent developer changes recorded yet.
            </div>
          ) : (
            overview.recentAudit.slice(0, 8).map((entry) => (
              <div
                key={entry.id}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold text-slate-900 dark:text-white">{entry.summary}</span>
                  <span className="text-slate-400 ml-2">by {entry.actor}</span>
                </div>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {new Date(entry.timestamp).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. Section Manager (Sections 1–4)
// ============================================================================

export const DevSectionManagerView: React.FC<{
  authHeaders: () => Record<string, string>;
  sections: DevSectionMeta[];
  exercises: ExerciseWithValidation[];
  onRefresh: () => void;
}> = ({ authHeaders, sections, exercises, onRefresh }) => {
  const [drafts, setDrafts] = useState<Record<number, DevSectionMeta>>({});
  const [savingNum, setSavingNum] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const next: Record<number, DevSectionMeta> = {};
    for (const s of sections) next[s.section] = { ...s };
    setDrafts(next);
  }, [sections]);

  const handleSave = async (num: 1 | 2 | 3 | 4) => {
    const draft = drafts[num];
    if (!draft) return;
    setSavingNum(num);
    setMsg(null);
    try {
      const res = await fetch(`/api/dev/sections/${num}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save section.');
      onRefresh();
      setMsg({ kind: 'ok', text: `Saved Section ${num} settings.` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSavingNum(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
          Section Manager (Sections 1–4)
        </h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Customize Sanskrit and English titles, descriptions, display order, visibility, and publish status
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            msg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {sections.map((sec) => {
          const d = drafts[sec.section] ?? sec;
          const topicCount = exercises.filter((e) => e.exercise.section === sec.section && !e.exercise.archived).length;
          return (
            <div
              key={sec.section}
              className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Section {sec.section}{' '}
                  <span className="text-xs font-semibold text-slate-500">({topicCount} topics)</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.enabled}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [sec.section]: { ...d, enabled: e.target.checked } }))
                    }
                  />
                  Enabled
                </label>
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-500">Sanskrit Title</label>
                <input
                  type="text"
                  value={d.titleSanskrit}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [sec.section]: { ...d, titleSanskrit: e.target.value } }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] font-devanagari text-sm font-bold text-slate-900 dark:text-white"
                />
                <label className="block text-[11px] font-bold text-slate-500">English Title</label>
                <input
                  type="text"
                  value={d.titleEnglish}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [sec.section]: { ...d, titleEnglish: e.target.value } }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-semibold text-slate-900 dark:text-white"
                />
                <label className="block text-[11px] font-bold text-slate-500">Description</label>
                <textarea
                  rows={2}
                  value={d.description}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [sec.section]: { ...d, description: e.target.value } }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500 font-bold">Order:</span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={d.order}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [sec.section]: { ...d, order: Math.max(1, Math.min(4, Number(e.target.value) || 1)) },
                      }))
                    }
                    className="w-16 px-2 py-1 rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
                  />
                  <select
                    value={d.status}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [sec.section]: { ...d, status: e.target.value as 'draft' | 'published' },
                      }))
                    }
                    className="px-2 py-1 rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={savingNum === sec.section}
                  onClick={() => void handleSave(sec.section)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingNum === sec.section ? 'Saving...' : 'Save Section'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 3. Topic & Exercise Manager (Add, Edit, Reorder, Duplicate, Archive, Delete, Publish, Restore)
// ============================================================================

export const DevTopicManagerView: React.FC<{
  authHeaders: () => Record<string, string>;
  exercises: ExerciseWithValidation[];
  onRefresh: () => void;
  onOpenQaEditor: () => void;
  onOpenVoiceStudio: () => void;
  mode?: 'topics' | 'exercises';
}> = ({ authHeaders, exercises, onRefresh, onOpenQaEditor, onOpenVoiceStudio, mode = 'topics' }) => {
  const [sectionFilter, setSectionFilter] = useState<'all' | 1 | 2 | 3 | 4>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTopic, setNewTopic] = useState({
    section: 1 as 1 | 2 | 3 | 4,
    code: '',
    titleDevanagari: '',
    titleEnglish: '',
    subtitle: '',
    targetQuestionCount: 10,
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<AbhyasaExercise>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const visible = useMemo(
    () =>
      exercises.filter(({ exercise }) => {
        if (!showArchived && exercise.archived) return false;
        if (sectionFilter !== 'all' && exercise.section !== sectionFilter) return false;
        return true;
      }),
    [exercises, sectionFilter, showArchived],
  );

  const handleCreate = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/dev/topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(newTopic),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create topic.');
      setCreating(false);
      setNewTopic({
        section: 1,
        code: '',
        titleDevanagari: '',
        titleEnglish: '',
        subtitle: '',
        targetQuestionCount: 10,
      });
      onRefresh();
      setMsg({ kind: 'ok', text: `Created topic "${data.exercise.titleEnglish}" as Draft.` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Create failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/dev/topics/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(editDraft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update topic.');
      setEditingId(null);
      onRefresh();
      setMsg({ kind: 'ok', text: `Saved topic "${data.exercise.titleEnglish}".` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePublishToggle = async (id: string, publish: boolean) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/abhyasa/exercises/${id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ publish }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not change publish status.');
      onRefresh();
      setMsg({ kind: 'ok', text: publish ? 'Topic published live!' : 'Topic moved to Draft.' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Publish change failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async (id: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/dev/topics/${id}/duplicate`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not duplicate topic.');
      onRefresh();
      setMsg({ kind: 'ok', text: `Duplicated topic as "${data.exercise.titleEnglish}".` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Duplicate failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveToggle = async (id: string, archived: boolean) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/dev/topics/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ archived }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Archive action failed.');
      onRefresh();
      setMsg({ kind: 'ok', text: archived ? 'Topic archived (hidden from learners).' : 'Topic restored from archive.' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Archive failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (id: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/dev/topics/${id}/restore`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No previous version found to restore.');
      onRefresh();
      setMsg({ kind: 'ok', text: `Restored previous version of "${data.exercise.titleEnglish}".` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Restore failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/dev/topics/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setConfirmDeleteId(null);
      onRefresh();
      setMsg({ kind: 'ok', text: 'Topic permanently deleted.' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (exerciseId: string, dir: -1 | 1) => {
    const ids: string[] = exercises.map((e) => e.exercise.id);
    const idx = ids.indexOf(exerciseId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    setBusy(true);
    try {
      const res = await fetch('/api/dev/topics/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ orderedIds: ids }),
      });
      if (res.ok) onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            {mode === 'exercises' ? 'Exercise Manager & Validation' : 'Topic Manager (Sections 1–4)'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Create, edit, reorder, duplicate, archive, publish/unpublish, or restore previous versions · एकवचनम् &amp; बहुवचनम् enforced
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Topic
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            msg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      {creating && (
        <div className="bg-white dark:bg-[#1C1C1E] border border-sky-300 dark:border-sky-700 rounded-xl p-4 space-y-3">
          <div className="text-sm font-extrabold text-slate-900 dark:text-white">Add New Learning Topic</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={newTopic.section}
              onChange={(e) => setNewTopic((p) => ({ ...p, section: Number(e.target.value) as 1 | 2 | 3 | 4 }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
            >
              <option value={1}>Section 1</option>
              <option value={2}>Section 2</option>
              <option value={3}>Section 3</option>
              <option value={4}>Section 4</option>
            </select>
            <input
              type="text"
              placeholder="Topic Code (e.g. 1H)"
              value={newTopic.code}
              onChange={(e) => setNewTopic((p) => ({ ...p, code: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
            />
            <input
              type="number"
              min={1}
              max={25}
              value={newTopic.targetQuestionCount}
              onChange={(e) => setNewTopic((p) => ({ ...p, targetQuestionCount: Number(e.target.value) || 10 }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
              placeholder="Target Questions"
            />
            <input
              type="text"
              placeholder="Sanskrit Title (Devanagari)"
              value={newTopic.titleDevanagari}
              onChange={(e) => setNewTopic((p) => ({ ...p, titleDevanagari: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] font-devanagari text-sm font-bold"
            />
            <input
              type="text"
              placeholder="English Title"
              value={newTopic.titleEnglish}
              onChange={(e) => setNewTopic((p) => ({ ...p, titleEnglish: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-semibold"
            />
            <input
              type="text"
              placeholder="Short Subtitle"
              value={newTopic.subtitle}
              onChange={(e) => setNewTopic((p) => ({ ...p, subtitle: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreate()}
              className="px-4 py-2 rounded-lg bg-[#007AFF] text-white text-xs font-extrabold cursor-pointer"
            >
              Create Topic
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 1, 2, 3, 4] as const).map((sec) => (
            <button
              key={String(sec)}
              type="button"
              onClick={() => setSectionFilter(sec)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                sectionFilter === sec
                  ? 'bg-[#007AFF] text-white'
                  : 'bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-zinc-300'
              }`}
            >
              {sec === 'all' ? `All (${exercises.length})` : `Section ${sec}`}
            </button>
          ))}
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Show Archived
        </label>
      </div>

      {/* Topic List */}
      <div className="space-y-2.5">
        {visible.map(({ exercise, validation }) => {
          const isEditing = editingId === exercise.id;
          return (
            <div
              key={exercise.id}
              className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-3.5 space-y-2.5"
            >
              {isEditing ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={editDraft.code ?? exercise.code}
                      onChange={(e) => setEditDraft((p) => ({ ...p, code: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
                    />
                    <input
                      type="text"
                      value={editDraft.titleDevanagari ?? exercise.titleDevanagari}
                      onChange={(e) => setEditDraft((p) => ({ ...p, titleDevanagari: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] font-devanagari text-sm font-bold"
                    />
                    <input
                      type="text"
                      value={editDraft.titleEnglish ?? exercise.titleEnglish}
                      onChange={(e) => setEditDraft((p) => ({ ...p, titleEnglish: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-semibold"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editDraft.subtitle ?? exercise.subtitle}
                      onChange={(e) => setEditDraft((p) => ({ ...p, subtitle: e.target.value }))}
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveEdit(exercise.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#007AFF] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-[#007AFF] tabular-nums">
                        Sec {exercise.section} · {exercise.code}
                      </span>
                      <span className="font-devanagari text-base font-extrabold text-slate-900 dark:text-white">
                        {exercise.titleDevanagari}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${
                          exercise.archived
                            ? 'bg-slate-100 text-slate-600 border-slate-300'
                            : exercise.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                        }`}
                      >
                        {exercise.archived ? 'Archived' : exercise.status}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                        {exercise.questions.length}/{exercise.targetQuestionCount} Qs
                      </span>
                      {!validation.validForPublish && (
                        <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                          • {validation.issues.filter((i) => i.severity === 'error').length} validation issue(s)
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      {exercise.titleEnglish} — {exercise.subtitle}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleMove(exercise.id, -1)}
                      title="Move up"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-zinc-300 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMove(exercise.id, 1)}
                      title="Move down"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-zinc-300 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(exercise.id);
                        setEditDraft({
                          code: exercise.code,
                          titleDevanagari: exercise.titleDevanagari,
                          titleEnglish: exercise.titleEnglish,
                          subtitle: exercise.subtitle,
                        });
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={onOpenQaEditor}
                      className="px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 text-xs font-bold cursor-pointer"
                    >
                      Q&amp;A
                    </button>
                    <button
                      type="button"
                      onClick={onOpenVoiceStudio}
                      className="px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer"
                    >
                      Voice
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handlePublishToggle(exercise.id, exercise.status !== 'published')}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                        exercise.status === 'published'
                          ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {exercise.status === 'published' ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDuplicate(exercise.id)}
                      title="Duplicate topic"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-zinc-300 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRestore(exercise.id)}
                      title="Restore previous version"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-zinc-300 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleArchiveToggle(exercise.id, !exercise.archived)}
                      title={exercise.archived ? 'Unarchive topic' : 'Archive topic'}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/12 text-slate-600 dark:text-zinc-300 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === exercise.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDelete(exercise.id)}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded border text-[11px] font-bold cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(exercise.id)}
                        title="Delete topic"
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 4. Image and Video Media Manager
// ============================================================================

export const DevMediaManagerView: React.FC<{
  authHeaders: () => Record<string, string>;
}> = ({ authHeaders }) => {
  const [assets, setAssets] = useState<MediaAssetWithUsage[]>([]);
  const [loading, setLoading] = useState(false);
  const [label, setLabel] = useState('');
  const [altText, setAltText] = useState('');
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dev/media', { headers: authHeaders() });
      if (!res.ok) throw new Error('Failed to load media library.');
      const data = await res.json();
      setAssets(Array.isArray(data.assets) ? data.assets : []);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Load failed.' });
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMsg(null);
    try {
      const base64Data = await fileToDataUrl(file);
      const res = await fetch('/api/dev/media/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          base64Data,
          label: label.trim() || file.name,
          altText: altText.trim() || file.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setLabel('');
      setAltText('');
      await loadAssets();
      setMsg({ kind: 'ok', text: `Uploaded "${data.asset.label}" permanently.` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Upload failed.' });
    }
  };

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !replacingId) return;
    setMsg(null);
    try {
      const base64Data = await fileToDataUrl(file);
      const res = await fetch(`/api/dev/media/${replacingId}/replace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ base64Data }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Replace failed.');
      setReplacingId(null);
      await loadAssets();
      setMsg({ kind: 'ok', text: 'Replaced media asset and updated all linked question/option slots.' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Replace failed.' });
    }
  };

  const handleDelete = async (id: string) => {
    setMsg(null);
    try {
      const res = await fetch(`/api/dev/media/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      setConfirmDeleteId(null);
      await loadAssets();
      setMsg({ kind: 'ok', text: 'Unused media file deleted.' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Image &amp; Video Media Manager
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Upload images (PNG/JPEG/WebP ≤5 MB) or videos (MP4/WebM ≤25 MB), edit alt text, replace assets, or delete unused files
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAssets()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            msg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Upload Box */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Asset label (e.g. Elephant 3D)"
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-semibold"
        />
        <input
          type="text"
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          placeholder="Accessible alt text description"
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
        />
        <div>
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
            onChange={(e) => void handleUpload(e)}
            className="hidden"
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
            onChange={(e) => void handleReplaceFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Image or Video
          </button>
        </div>
      </div>

      {/* Media Grid */}
      {assets.length === 0 ? (
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-8 text-center text-xs text-slate-500">
          No uploaded media files yet. Upload an image or video above to assign it to questions, answers, or lessons.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/10] bg-slate-100 dark:bg-zinc-900 relative overflow-hidden">
                {asset.mediaType === 'video' ? (
                  <video src={asset.url} controls className="w-full h-full object-cover" />
                ) : (
                  <img
                    src={asset.url}
                    alt={asset.altText || asset.label}
                    className="w-full h-full object-cover"
                  />
                )}
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold inline-flex items-center gap-1">
                  {asset.mediaType === 'video' ? <Video className="w-3 h-3" /> : <FileImage className="w-3 h-3" />}
                  {asset.mediaType.toUpperCase()}
                </span>
              </div>
              <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {asset.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    Alt: {asset.altText || '—'} · {Math.round(asset.sizeBytes / 1024)} KB · Used in {asset.usageCount} slot(s)
                  </div>
                  <code className="block text-[10px] text-slate-400 truncate mt-1">{asset.url}</code>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setReplacingId(asset.id);
                      replaceInputRef.current?.click();
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 text-[11px] font-bold cursor-pointer"
                  >
                    Replace File
                  </button>
                  {confirmDeleteId === asset.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDelete(asset.id)}
                        className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded border text-[11px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={asset.usageCount > 0}
                      title={
                        asset.usageCount > 0
                          ? 'In use by questions/options — replace file instead'
                          : 'Delete unused file'
                      }
                      onClick={() => setConfirmDeleteId(asset.id)}
                      className="px-2.5 py-1 rounded-lg text-rose-600 disabled:opacity-35 text-[11px] font-bold cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 5. Sanskrit Content Editor (Letters, Vocab, Sentences, Grammar, Stories, Subhashitas, Shlokas)
// ============================================================================

const CONTENT_CATEGORIES: Array<{ id: SanskritContentCategory; label: string }> = [
  { id: 'letter', label: 'Letters (वर्णमाला)' },
  { id: 'vocabulary', label: 'Vocabulary' },
  { id: 'sentence', label: 'Sentences' },
  { id: 'grammar', label: 'Grammar Rules' },
  { id: 'verb_form', label: 'Verb Forms' },
  { id: 'vachana', label: 'Singular / Plural' },
  { id: 'instruction', label: 'Instructions' },
  { id: 'explanation', label: 'Explanations' },
  { id: 'story', label: 'Stories' },
  { id: 'subhashita', label: 'Subhashitas' },
  { id: 'shloka', label: 'Shlokas' },
  { id: 'game_instruction', label: 'Game Instructions' },
];

export const DevSanskritContentEditorView: React.FC<{
  authHeaders: () => Record<string, string>;
  items: DevSanskritContentItem[];
  onRefresh: () => void;
}> = ({ authHeaders, items, onRefresh }) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<DevSanskritContentItem> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.sanskritText.toLowerCase().includes(q) ||
          item.englishMeaning.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, categoryFilter, search]);

  const handleSave = async (status: 'draft' | 'published') => {
    if (!editing) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/dev/sanskrit-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ ...editing, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save Sanskrit content.');
      setEditing(null);
      onRefresh();
      setMsg({ kind: 'ok', text: `Saved "${data.item.title}" (${status}).` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (id: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/dev/sanskrit-content/${id}/restore`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Restore failed.');
      onRefresh();
      setMsg({ kind: 'ok', text: `Restored previous version of "${data.item.title}".` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Restore failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/dev/sanskrit-content/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok) {
        onRefresh();
        setMsg({ kind: 'ok', text: 'Content item deleted.' });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Sanskrit Content Editor
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Manage letters, vocabulary, sentences, grammar, verb forms, singular/plural, stories, subhashitas &amp; shlokas · द्विवचनम् blocked automatically
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              category: 'vocabulary',
              title: '',
              sanskritText: '',
              iast: '',
              englishMeaning: '',
              grammarNote: '',
              singularForm: '',
              pluralForm: '',
              status: 'draft',
            })
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Content Item
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            msg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      {editing && (
        <div className="bg-white dark:bg-[#1C1C1E] border border-sky-300 dark:border-sky-700 rounded-xl p-4 space-y-3">
          <div className="text-sm font-extrabold text-slate-900 dark:text-white">
            {editing.id ? 'Edit Sanskrit Content' : 'Create Sanskrit Content'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={editing.category || 'vocabulary'}
              onChange={(e) => setEditing((p) => ({ ...p, category: e.target.value as SanskritContentCategory }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
            >
              {CONTENT_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Item Title (e.g. Gaja / Elephant)"
              value={editing.title || ''}
              onChange={(e) => setEditing((p) => ({ ...p, title: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Sanskrit Devanagari Text (एकवचनम् & बहुवचनम् only)"
            value={editing.sanskritText || ''}
            onChange={(e) => setEditing((p) => ({ ...p, sanskritText: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] font-devanagari text-base font-bold"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              placeholder="IAST Transliteration (optional)"
              value={editing.iast || ''}
              onChange={(e) => setEditing((p) => ({ ...p, iast: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
            />
            <input
              type="text"
              placeholder="English Meaning / Explanation"
              value={editing.englishMeaning || ''}
              onChange={(e) => setEditing((p) => ({ ...p, englishMeaning: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
            />
            <input
              type="text"
              placeholder="एकवचनम् (Singular Form)"
              value={editing.singularForm || ''}
              onChange={(e) => setEditing((p) => ({ ...p, singularForm: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] font-devanagari text-xs"
            />
            <input
              type="text"
              placeholder="बहुवचनम् (Plural Form)"
              value={editing.pluralForm || ''}
              onChange={(e) => setEditing((p) => ({ ...p, pluralForm: e.target.value }))}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] font-devanagari text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave('draft')}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-extrabold cursor-pointer"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave('published')}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
            >
              Publish Live
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-3 py-2 rounded-lg text-xs font-bold text-slate-500 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Filter & Search */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
        >
          <option value="all">All Categories ({items.length})</option>
          {CONTENT_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Devanagari, title, or meaning..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-3.5 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-extrabold uppercase text-[#007AFF]">{item.category}</span>
                  <span className="text-[10px] font-bold text-slate-500">· {item.status}</span>
                </div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white mt-0.5">{item.title}</div>
                <div className="font-devanagari text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {item.sanskritText}
                </div>
                <div className="text-xs text-slate-500 dark:text-zinc-400">{item.englishMeaning}</div>
                {(item.singularForm || item.pluralForm) && (
                  <div className="text-[11px] font-devanagari text-slate-600 dark:text-zinc-300 mt-1">
                    एकवचनम्: <strong>{item.singularForm || '—'}</strong> · बहुवचनम्:{' '}
                    <strong>{item.pluralForm || '—'}</strong>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => speakSanskrit(item.sanskritText, undefined, 'sentence', undefined, `content:${item.id}`)}
                className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-[#007AFF] cursor-pointer shrink-0"
                title="Preview audio"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setEditing({ ...item })}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 font-bold cursor-pointer"
              >
                Edit
              </button>
              {item.previousVersion && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRestore(item.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restore Previous
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete(item.id)}
                className="px-2 py-1 rounded-lg text-rose-600 font-bold cursor-pointer ml-auto"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// 6. Game Manager
// ============================================================================

export const DevGameManagerView: React.FC<{
  authHeaders: () => Record<string, string>;
  games: DevGameConfig[];
  onRefresh: () => void;
}> = ({ authHeaders, games, onRefresh }) => {
  const [drafts, setDrafts] = useState<Record<string, DevGameConfig>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const map: Record<string, DevGameConfig> = {};
    for (const g of games) map[g.id] = { ...g };
    setDrafts(map);
  }, [games]);

  const handleSaveGame = async (id: string) => {
    const draft = drafts[id];
    if (!draft) return;
    setSavingId(id);
    setMsg(null);
    try {
      const res = await fetch(`/api/dev/games/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update game.');
      onRefresh();
      setMsg({ kind: 'ok', text: `Saved "${data.game.title}".` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleMove = async (id: string, dir: -1 | 1) => {
    const ids = games.map((g) => g.id);
    const idx = ids.indexOf(id as DevGameConfig['id']);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    await fetch('/api/dev/games/reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ orderedIds: ids }),
    });
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
          Game Manager
        </h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Enable or disable games, edit titles &amp; instructions, set difficulty, question count, age groups, and display order
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            msg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="space-y-3">
        {games.map((g) => {
          const d = drafts[g.id] ?? g;
          return (
            <div
              key={g.id}
              className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleMove(g.id, -1)}
                    className="p-1 rounded border border-slate-200 dark:border-white/12 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMove(g.id, 1)}
                    className="p-1 rounded border border-slate-200 dark:border-white/12 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    #{g.order} · {g.title}
                  </span>
                  <span className="font-devanagari text-xs text-slate-500">{g.sanskritTitle}</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.enabled}
                    onChange={(e) => setDrafts((p) => ({ ...p, [g.id]: { ...d, enabled: e.target.checked } }))}
                  />
                  {d.enabled ? 'Enabled' : 'Disabled'}
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  value={d.title}
                  onChange={(e) => setDrafts((p) => ({ ...p, [g.id]: { ...d, title: e.target.value } }))}
                  placeholder="English Title"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
                />
                <input
                  type="text"
                  value={d.sanskritTitle}
                  onChange={(e) => setDrafts((p) => ({ ...p, [g.id]: { ...d, sanskritTitle: e.target.value } }))}
                  placeholder="Sanskrit Title"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] font-devanagari text-xs font-bold"
                />
                <select
                  value={d.difficulty}
                  onChange={(e) =>
                    setDrafts((p) => ({
                      ...p,
                      [g.id]: { ...d, difficulty: e.target.value as 'easy' | 'medium' | 'challenge' },
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="challenge">Challenge</option>
                </select>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500 font-bold">Qs:</span>
                  <input
                    type="number"
                    min={3}
                    max={30}
                    value={d.questionCount}
                    onChange={(e) =>
                      setDrafts((p) => ({ ...p, [g.id]: { ...d, questionCount: Number(e.target.value) || 8 } }))
                    }
                    className="w-16 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
                  />
                  <select
                    value={d.status}
                    onChange={(e) =>
                      setDrafts((p) => ({ ...p, [g.id]: { ...d, status: e.target.value as 'draft' | 'published' } }))
                    }
                    className="flex-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={d.description}
                  onChange={(e) => setDrafts((p) => ({ ...p, [g.id]: { ...d, description: e.target.value } }))}
                  placeholder="Card Description"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
                />
                <input
                  type="text"
                  value={d.instructions}
                  onChange={(e) => setDrafts((p) => ({ ...p, [g.id]: { ...d, instructions: e.target.value } }))}
                  placeholder="Learner Game Instructions"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingId === g.id}
                  onClick={() => void handleSaveGame(g.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingId === g.id ? 'Saving...' : 'Save Game'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 7. Website Appearance & Settings (Draft / Preview / Publish / Cancel / Restore)
// ============================================================================

export const DevSiteSettingsView: React.FC<{
  authHeaders: () => Record<string, string>;
  onPublishedSiteConfigChanged?: () => void;
}> = ({ authHeaders, onPublishedSiteConfigChanged }) => {
  const [draft, setDraft] = useState<DevSiteSettings | null>(null);
  const [published, setPublished] = useState<DevSiteSettings | null>(null);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/dev/settings', { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      setDraft(data.draft);
      setPublished(data.published);
      setHasPrevious(Boolean(data.hasPreviousVersion));
    } catch {
      // Ignore
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSaveDraft = async () => {
    if (!draft) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/dev/settings/draft', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ settings: draft }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save draft.');
      setDraft(data.draft);
      setMsg({ kind: 'ok', text: 'Draft saved safely. Click "Publish Live" when ready to apply to ShabdaFun.' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Save draft failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    if (!draft) return;
    setBusy(true);
    setMsg(null);
    try {
      // Save draft first so latest edits are published cleanly
      const saveRes = await fetch('/api/dev/settings/draft', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ settings: draft }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok) throw new Error(saveData.error || 'Validation failed.');

      const pubRes = await fetch('/api/dev/settings/publish', {
        method: 'POST',
        headers: authHeaders(),
      });
      const pubData = await pubRes.json();
      if (!pubRes.ok) throw new Error(pubData.error || 'Publish failed.');
      setDraft(pubData.draft);
      setPublished(pubData.published);
      setHasPrevious(Boolean(pubData.hasPreviousVersion));
      onPublishedSiteConfigChanged?.();
      setMsg({ kind: 'ok', text: 'Website settings published live across ShabdaFun!' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Publish failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRestorePrevious = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/dev/settings/restore', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Restore failed.');
      setDraft(data.draft);
      setPublished(data.published);
      onPublishedSiteConfigChanged?.();
      setMsg({ kind: 'ok', text: 'Restored previous published website settings!' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Restore failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (!draft) {
    return (
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-8 text-center text-xs text-slate-500">
        Loading website settings...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Website Appearance &amp; Settings
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Configure homepage copy, 6 learning tiles, bottom navigation labels, audio preferences, and announcements (clean learner header preserved)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {published && (
            <button
              type="button"
              onClick={() => setDraft({ ...published })}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
            >
              Cancel Unsaved
            </button>
          )}
          {hasPrevious && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRestorePrevious()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 text-xs font-extrabold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore Previous
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveDraft()}
            className="px-3.5 py-1.5 rounded-lg border border-[#007AFF] text-[#007AFF] text-xs font-extrabold cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePublish()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Publish Live
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            msg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Homepage & Navigation Labels */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
          Homepage Header Copy &amp; 5-Tab Navigation Labels
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Homepage Kicker</label>
            <input
              type="text"
              value={draft.homepageKicker}
              onChange={(e) => setDraft((p) => (p ? { ...p, homepageKicker: e.target.value } : p))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">Homepage Headline</label>
            <input
              type="text"
              value={draft.homepageHeadline}
              onChange={(e) => setDraft((p) => (p ? { ...p, homepageHeadline: e.target.value } : p))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(['arcade', 'abhyasa', 'leaderboard', 'wordbook', 'stars'] as const).map((tabKey) => (
            <div key={tabKey}>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Tab: {tabKey}
              </label>
              <input
                type="text"
                value={draft.navLabels[tabKey]}
                onChange={(e) =>
                  setDraft((p) =>
                    p ? { ...p, navLabels: { ...p.navLabels, [tabKey]: e.target.value } } : p,
                  )
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 6 Homepage Learning Tiles Configuration */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-3">
        <div className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
          Homepage 6 Learning Tiles (Title, Visibility &amp; Order)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {draft.categoryTiles.map((tile, idx) => (
            <div
              key={tile.id}
              className="rounded-xl border border-slate-200 dark:border-white/10 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  Tile #{idx + 1} ({tile.id})
                </span>
                <label className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tile.visible}
                    onChange={(e) =>
                      setDraft((p) => {
                        if (!p) return p;
                        const nextTiles = p.categoryTiles.map((t, i) =>
                          i === idx ? { ...t, visible: e.target.checked } : t,
                        );
                        return { ...p, categoryTiles: nextTiles };
                      })
                    }
                  />
                  Visible
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={tile.title}
                  onChange={(e) =>
                    setDraft((p) =>
                      p
                        ? {
                            ...p,
                            categoryTiles: p.categoryTiles.map((t, i) =>
                              i === idx ? { ...t, title: e.target.value } : t,
                            ),
                          }
                        : p,
                    )
                  }
                  placeholder="Tile Title"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
                />
                <input
                  type="text"
                  value={tile.sanskritLabel}
                  onChange={(e) =>
                    setDraft((p) =>
                      p
                        ? {
                            ...p,
                            categoryTiles: p.categoryTiles.map((t, i) =>
                              i === idx ? { ...t, sanskritLabel: e.target.value } : t,
                            ),
                          }
                        : p,
                    )
                  }
                  placeholder="Sanskrit Label"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] font-devanagari text-xs font-bold"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audio Preferences & Site Announcement */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
            Audio &amp; Theme Preferences
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.audioPreferences.preferDeveloperRecordingsWhenPublished}
              onChange={(e) =>
                setDraft((p) =>
                  p
                    ? {
                        ...p,
                        audioPreferences: {
                          ...p.audioPreferences,
                          preferDeveloperRecordingsWhenPublished: e.target.checked,
                        },
                      }
                    : p,
                )
              }
            />
            Play Published Developer Voice Recordings over AI (per assigned item)
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.audioPreferences.duckAmbientDuringSpeech}
              onChange={(e) =>
                setDraft((p) =>
                  p
                    ? {
                        ...p,
                        audioPreferences: {
                          ...p.audioPreferences,
                          duckAmbientDuringSpeech: e.target.checked,
                        },
                      }
                    : p,
                )
              }
            />
            Softly duck ambient nature sounds while Sanskrit voice speaks
          </label>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">Default Theme:</span>
            <select
              value={draft.themeDefault}
              onChange={(e) =>
                setDraft((p) =>
                  p ? { ...p, themeDefault: e.target.value as 'light' | 'dark' | 'system' } : p,
                )
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </div>

        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
              Homepage Announcement Banner
            </span>
            <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={draft.announcement.enabled}
                onChange={(e) =>
                  setDraft((p) =>
                    p
                      ? { ...p, announcement: { ...p.announcement, enabled: e.target.checked } }
                      : p,
                  )
                }
              />
              Show Banner
            </label>
          </div>
          <input
            type="text"
            value={draft.announcement.title}
            onChange={(e) =>
              setDraft((p) =>
                p ? { ...p, announcement: { ...p.announcement, title: e.target.value } } : p,
              )
            }
            placeholder="Announcement Title (e.g. New Section 4 Audio Live!)"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
          />
          <textarea
            rows={2}
            value={draft.announcement.message}
            onChange={(e) =>
              setDraft((p) =>
                p ? { ...p, announcement: { ...p.announcement, message: e.target.value } } : p,
              )
            }
            placeholder="Short friendly message for learners..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
          />
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 8. Account & Security Settings + Full Developer Audit Log
// ============================================================================

export const DevAccountSecurityView: React.FC<{
  authHeaders: () => Record<string, string>;
  currentUsername: string;
  onTokenRotated: (newToken: string, newUsername: string) => void;
}> = ({ authHeaders, currentUsername, onTokenRotated }) => {
  const [profile, setProfile] = useState<{
    username: string;
    recoveryHint: string;
    createdAt: string;
    updatedAt: string;
    lastLoginAt: string | null;
  } | null>(null);
  const [auditEntries, setAuditEntries] = useState<DevAuditEntry[]>([]);
  const [currentPin, setCurrentPin] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [newRecoveryHint, setNewRecoveryHint] = useState('');
  const [newRecoveryAnswer, setNewRecoveryAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [profRes, audRes] = await Promise.all([
        fetch('/api/dev/auth/profile', { headers: authHeaders() }),
        fetch('/api/dev/audit?limit=60', { headers: authHeaders() }),
      ]);
      if (profRes.ok) {
        const d = await profRes.json();
        setProfile(d.profile);
      }
      if (audRes.ok) {
        const d = await audRes.json();
        setAuditEntries(Array.isArray(d.entries) ? d.entries : []);
      }
    } catch {
      // Ignore
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUpdateCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/dev/auth/change-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          currentPin,
          newUsername: newUsername.trim() || undefined,
          newPin: newPin.trim() || undefined,
          confirmNewPin: confirmNewPin.trim() || undefined,
          newRecoveryHint: newRecoveryHint.trim() || undefined,
          newRecoveryAnswer: newRecoveryAnswer.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update credentials.');
      if (data.token) {
        onTokenRotated(data.token, data.username || currentUsername);
      }
      if (data.profile) setProfile(data.profile);
      setCurrentPin('');
      setNewUsername('');
      setNewPin('');
      setConfirmNewPin('');
      setNewRecoveryHint('');
      setNewRecoveryAnswer('');
      setMsg({
        kind: 'ok',
        text: 'Developer credentials updated securely. Any older sessions have been signed out automatically.',
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          Developer Account &amp; Security Settings
        </h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Your 6-digit PIN and recovery passphrase are stored strictly as salted cryptographic hashes on the server and are never shown in plain text.
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            msg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={(e) => void handleUpdateCredentials(e)}
          className="lg:col-span-6 bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 space-y-3"
        >
          <div className="text-sm font-extrabold text-slate-900 dark:text-white">
            Change Username, 6-Digit PIN, or Recovery Method
          </div>
          {profile && (
            <div className="rounded-lg bg-slate-50 dark:bg-[#2C2C2E] p-3 text-xs space-y-1">
              <div>
                Current Username: <strong className="text-slate-900 dark:text-white">{profile.username}</strong>
              </div>
              <div className="text-slate-500 dark:text-zinc-400">
                Recovery Question: {profile.recoveryHint}
              </div>
              {profile.lastLoginAt && (
                <div className="text-slate-500 dark:text-zinc-400">
                  Last Sign-In: {new Date(profile.lastLoginAt).toLocaleString()}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-1">
              Current 6-Digit PIN (Required)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-mono tracking-widest"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                New Username (optional)
              </label>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder={profile?.username || 'Keep current'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                New 6-Digit PIN (optional)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 digits"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-mono tracking-widest"
              />
            </div>
          </div>

          {newPin.length > 0 && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Confirm New 6-Digit PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmNewPin}
                onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Re-enter 6 digits"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-mono tracking-widest"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                New Recovery Question (optional)
              </label>
              <input
                type="text"
                value={newRecoveryHint}
                onChange={(e) => setNewRecoveryHint(e.target.value)}
                placeholder="Keep current"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                New Recovery Passphrase (optional)
              </label>
              <input
                type="password"
                value={newRecoveryAnswer}
                onChange={(e) => setNewRecoveryAnswer(e.target.value)}
                placeholder="Keep current"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || currentPin.length !== 6}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            <KeyRound className="w-3.5 h-3.5" />
            {busy ? 'Updating...' : 'Save Security Changes'}
          </button>
        </form>

        {/* Full Audit Log */}
        <div className="lg:col-span-6 bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#007AFF]" />
              Developer Change &amp; Security Audit Log ({auditEntries.length})
            </span>
            <button
              type="button"
              onClick={() => void loadData()}
              className="text-xs font-bold text-[#007AFF] cursor-pointer"
            >
              Refresh
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-white/10 max-h-[380px] overflow-y-auto">
            {auditEntries.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 text-center">No audit entries yet.</div>
            ) : (
              auditEntries.map((entry) => (
                <div key={entry.id} className="px-4 py-2.5 text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{entry.summary}</span>
                    <span className="text-[10px] font-bold uppercase text-slate-400 shrink-0">
                      {entry.module}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {entry.actor} · {new Date(entry.timestamp).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Security reminders: Always sign out on shared devices. Failed sign-ins trigger automatic
          temporary lockouts (1 min, 5 min, 15 min) to protect your Developer Control Panel.
        </span>
      </div>
    </div>
  );
};
