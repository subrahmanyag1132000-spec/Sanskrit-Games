import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileDiff,
  GitBranch,
  GitCommit,
  HardDrive,
  History,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ReleaseStage,
  RollbackPreviewResult,
  VersionAuditEntry,
  VersionDiffResult,
  VersionOverviewPayload,
  VersionRecord,
} from '../../../shared/versionControlTypes';
import { ALLOWED_STAGE_TRANSITIONS } from '../../../shared/versionControlTypes';

interface VersionControlPanelProps {
  authHeaders: () => Record<string, string>;
  onPublishedVersionChanged?: (version: string) => void;
}

type SubTab = 'history' | 'compare' | 'audit';

const STAGE_META: Record<
  ReleaseStage,
  { label: string; badge: string; dot: string; description: string }
> = {
  development: {
    label: 'Development',
    badge:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700',
    dot: 'bg-slate-400',
    description: 'Active work & auto-backups (never shown to students)',
  },
  testing: {
    label: 'Testing',
    badge:
      'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/40',
    dot: 'bg-amber-500',
    description: 'Ready for developer verification before approval',
  },
  approved: {
    label: 'Approved',
    badge:
      'bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-500/15 dark:text-blue-200 dark:border-blue-500/40',
    dot: 'bg-blue-500',
    description: 'Verified & protected — ready to publish',
  },
  published: {
    label: 'Published',
    badge:
      'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/40',
    dot: 'bg-emerald-500',
    description: 'Live stable version served to students',
  },
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const VersionControlPanel: React.FC<VersionControlPanelProps> = ({
  authHeaders,
  onPublishedVersionChanged,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('history');
  const [overview, setOverview] = useState<VersionOverviewPayload | null>(null);
  const [auditItems, setAuditItems] = useState<VersionAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showAutoBackups, setShowAutoBackups] = useState(true);

  // Create release / backup modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newVersion, setNewVersion] = useState('');
  const [newStage, setNewStage] = useState<'development' | 'testing'>('development');
  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newChangesText, setNewChangesText] = useState('');
  const [newFixesText, setNewFixesText] = useState('');
  const [commitGit, setCommitGit] = useState(true);

  // Comparison state
  const [compareFrom, setCompareFrom] = useState('');
  const [compareTo, setCompareTo] = useState('working');
  const [diffResult, setDiffResult] = useState<VersionDiffResult | null>(null);
  const [diffFilter, setDiffFilter] = useState<'all' | 'added' | 'modified' | 'deleted'>('all');
  const [diffCategory, setDiffCategory] = useState<string>('all');

  // Rollback preview / confirm modal state
  const [rollbackPreview, setRollbackPreview] = useState<RollbackPreviewResult | null>(null);
  const [rollbackConfirmed, setRollbackConfirmed] = useState(false);

  // Publish confirmation modal state
  const [publishCandidate, setPublishCandidate] = useState<VersionRecord | null>(null);

  // Audit search state
  const [auditQuery, setAuditQuery] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/dev/versions', {
        cache: 'no-store',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not load version history.');
      }
      const payload = data as VersionOverviewPayload;
      setOverview(payload);
      if (payload.currentPublished?.version && onPublishedVersionChanged) {
        onPublishedVersionChanged(payload.currentPublished.version);
      }
      setCompareFrom((prev) => {
        if (prev) return prev;
        return payload.currentPublished?.id || payload.versions[0]?.id || '';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load version history.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders, onPublishedVersionChanged]);

  const loadAudit = useCallback(async () => {
    try {
      const res = await fetch('/api/dev/versions/audit?limit=250', {
        cache: 'no-store',
        headers: authHeaders(),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: VersionAuditEntry[] };
      setAuditItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      // Ignore transient error when viewing audit
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (subTab === 'audit' && overview?.canMutate) {
      void loadAudit();
    }
  }, [subTab, overview?.canMutate, loadAudit]);

  const visibleVersions = useMemo(() => {
    if (!overview) return [];
    return showAutoBackups
      ? overview.versions
      : overview.versions.filter((v) => !v.isAutoBackup);
  }, [overview, showAutoBackups]);

  const filteredDiffFiles = useMemo(() => {
    if (!diffResult) return [];
    return diffResult.files.filter((f) => {
      if (diffFilter !== 'all' && f.status !== diffFilter) return false;
      if (diffCategory !== 'all' && f.category !== diffCategory) return false;
      return true;
    });
  }, [diffResult, diffFilter, diffCategory]);

  const filteredAudit = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return auditItems;
    return auditItems.filter(
      (a) =>
        a.summary.toLowerCase().includes(q) ||
        a.actorEmail.toLowerCase().includes(q) ||
        (a.targetVersion || '').toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q),
    );
  }, [auditItems, auditQuery]);

  const openCreateModal = () => {
    setError(null);
    setNotice(null);
    setNewVersion(overview?.suggestedNext.patch || '1.9.1');
    setNewStage('development');
    setNewTitle('');
    setNewSummary('');
    setNewChangesText('');
    setNewFixesText('');
    setCommitGit(true);
    setShowCreateModal(true);
  };

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create');
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/dev/versions/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          version: newVersion.trim(),
          stage: newStage,
          title: newTitle.trim(),
          summary: newSummary.trim(),
          changes: newChangesText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          fixes: newFixesText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          commitGit,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not create backup release.');
      setShowCreateModal(false);
      setNotice(`Saved backup snapshot for v${data.record.version} (${data.record.stage}).`);
      await loadOverview();
      if (subTab === 'audit') await loadAudit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create backup release.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePromote = async (record: VersionRecord, targetStage: ReleaseStage) => {
    setBusyAction(`promote-${record.id}`);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/dev/versions/${encodeURIComponent(record.id)}/promote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ targetStage }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Stage promotion failed.');
      setPublishCandidate(null);
      setNotice(`Version v${record.version} moved to ${STAGE_META[targetStage].label}.`);
      await loadOverview();
      if (subTab === 'audit') await loadAudit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stage promotion failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunCompare = async () => {
    if (!compareFrom || !compareTo) return;
    setBusyAction('compare');
    setError(null);
    try {
      const qs = new URLSearchParams({ from: compareFrom, to: compareTo });
      const res = await fetch(`/api/dev/versions/compare?${qs.toString()}`, {
        cache: 'no-store',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Comparison failed.');
      setDiffResult(data as VersionDiffResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenRollbackPreview = async (record: VersionRecord) => {
    setBusyAction(`preview-${record.id}`);
    setError(null);
    setNotice(null);
    setRollbackConfirmed(false);
    try {
      const res = await fetch(
        `/api/dev/versions/${encodeURIComponent(record.id)}/rollback-preview`,
        {
          cache: 'no-store',
          headers: authHeaders(),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not load rollback preview.');
      setRollbackPreview(data as RollbackPreviewResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load rollback preview.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExecuteRollback = async () => {
    if (!rollbackPreview || !rollbackConfirmed) return;
    setBusyAction('rollback');
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/dev/versions/${encodeURIComponent(rollbackPreview.target.id)}/rollback`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({ confirm: true }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Rollback failed.');
      setRollbackPreview(null);
      setRollbackConfirmed(false);
      setNotice(
        `Restored application to v${data.restoredTo.version}. Pre-rollback safety backup saved (${data.preRollbackBackup.id}). All student data stayed untouched.`,
      );
      await loadOverview();
      if (subTab === 'audit') await loadAudit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteDraft = async (record: VersionRecord) => {
    setBusyAction(`delete-${record.id}`);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/dev/versions/${encodeURIComponent(record.id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not delete draft.');
      setNotice(`Deleted non-stable draft v${record.version}.`);
      await loadOverview();
      if (subTab === 'audit') await loadAudit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete draft.');
    } finally {
      setBusyAction(null);
    }
  };

  const currentPublished = overview?.currentPublished ?? null;
  const activeVersionLabel = currentPublished?.version || overview?.packageVersion || '1.9.0';

  return (
    <div className="space-y-4">
      {/* Header Summary Card */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Version Control &amp; Backup Vault
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold border bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/40">
                <Tag className="w-3 h-3" />v{activeVersionLabel}
              </span>
              {currentPublished && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-[#2C2C2E] text-slate-600 dark:text-zinc-300">
                  <Lock className="w-3 h-3" />
                  Stable Protected
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Semantic releases, deduplicated SHA-256 backups, Git history, content diffs, and safe rollback — completely separate from student data.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {overview?.canMutate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Backup / Release
              </button>
            )}
          </div>
        </div>

        {/* Status Metrics Strip */}
        {overview && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#2C2C2E]/50 p-3 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                <Archive className="w-3.5 h-3.5" />
                Backup Vault
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                {overview.vault.totalBackups} snapshot{overview.vault.totalBackups === 1 ? '' : 's'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                {formatBytes(overview.vault.deduplicatedSizeBytes)} deduplicated ({overview.vault.uniqueObjects} files)
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#2C2C2E]/50 p-3 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                <GitBranch className="w-3.5 h-3.5" />
                Git Repository
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                {overview.git.initialized ? overview.git.branch || 'main' : 'Not initialized'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                {overview.git.initialized
                  ? `${overview.git.headShort || '—'} · ${overview.git.latestTag || 'no tag'} · ${overview.git.dirtyFileCount} modified`
                  : overview.git.available
                    ? 'Ready to initialize'
                    : 'Git unavailable'}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#2C2C2E]/50 p-3 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Last Stable Backup
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                {overview.vault.lastStableVersion ? `v${overview.vault.lastStableVersion}` : 'Pending'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                {overview.vault.protectedCount} protected · never overwritten
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/10 p-3 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                <HardDrive className="w-3.5 h-3.5" />
                Student Data Safe
              </div>
              <div className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                Isolated in Firestore
              </div>
              <div className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                Scores, stars &amp; accounts untouched by rollbacks
              </div>
            </div>
          </div>
        )}

        {/* Release Pipeline Strip */}
        {overview && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
            {(['development', 'testing', 'approved', 'published'] as ReleaseStage[]).map(
              (stage, i) => (
                <React.Fragment key={stage}>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold ${STAGE_META[stage].badge}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${STAGE_META[stage].dot}`} />
                    {STAGE_META[stage].label}: {overview.stageCounts[stage]}
                  </span>
                  {i < 3 && (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </React.Fragment>
              ),
            )}
          </div>
        )}
      </div>

      {/* Notices & Errors */}
      {error && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-bold text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C1E] p-1 gap-1">
          {[
            { id: 'history' as const, label: 'Version History', icon: History },
            { id: 'compare' as const, label: 'Compare Versions', icon: FileDiff },
            ...(overview?.canMutate
              ? [{ id: 'audit' as const, label: 'Audit Log', icon: ShieldCheck }]
              : []),
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#007AFF] text-white'
                    : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-[#2C2C2E]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {subTab === 'history' && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showAutoBackups}
              onChange={(e) => setShowAutoBackups(e.target.checked)}
              className="rounded border-slate-300"
            />
            Show automatic backups
          </label>
        )}
      </div>

      {/* ========================= HISTORY TAB ========================= */}
      {subTab === 'history' && (
        <div className="space-y-3">
          {!loading && visibleVersions.length === 0 && (
            <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
              No version snapshots found yet. Click <strong>Create Backup / Release</strong> to save the first snapshot.
            </div>
          )}

          {visibleVersions.map((v) => {
            const nextStages = ALLOWED_STAGE_TRANSITIONS[v.stage] || [];
            const isCurrent = overview?.currentPublished?.id === v.id;
            const canDelete = overview?.canMutate && !v.isProtected && v.stage !== 'published' && v.stage !== 'approved' && !isCurrent;

            return (
              <div
                key={v.id}
                className={`bg-white dark:bg-[#1C1C1E] border rounded-xl p-4 space-y-3 ${
                  isCurrent
                    ? 'border-emerald-300 dark:border-emerald-500/50'
                    : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        v{v.version}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${STAGE_META[v.stage].badge}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${STAGE_META[v.stage].dot}`} />
                        {STAGE_META[v.stage].label}
                      </span>
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white">
                          LIVE
                        </span>
                      )}
                      {v.isAutoBackup && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-[#2C2C2E] text-slate-600 dark:text-zinc-300">
                          Auto-Backup
                        </span>
                      )}
                      {v.isProtected && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-zinc-400">
                          <Lock className="w-3 h-3" />
                          Protected
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-slate-800 dark:text-zinc-100">
                      {v.title}
                    </div>
                    {v.summary && (
                      <p className="text-xs text-slate-500 dark:text-zinc-400">{v.summary}</p>
                    )}
                  </div>

                  <div className="text-right text-[11px] text-slate-500 dark:text-zinc-400 shrink-0 space-y-0.5">
                    <div className="inline-flex items-center gap-1 font-semibold">
                      <Clock className="w-3 h-3" />
                      {formatDateTime(v.createdAt)}
                    </div>
                    <div>By {v.authorEmail}</div>
                  </div>
                </div>

                {(v.changes.length > 0 || v.fixes.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    {v.changes.length > 0 && (
                      <div className="rounded-lg bg-slate-50 dark:bg-[#2C2C2E]/50 p-2.5 space-y-1">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                          Changes
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-zinc-200">
                          {v.changes.slice(0, 5).map((c, idx) => (
                            <li key={idx}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {v.fixes.length > 0 && (
                      <div className="rounded-lg bg-amber-50/60 dark:bg-amber-500/10 p-2.5 space-y-1">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                          Fixes
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 text-slate-700 dark:text-zinc-200">
                          {v.fixes.slice(0, 5).map((f, idx) => (
                            <li key={idx}>{f}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/5 text-[11px] text-slate-500 dark:text-zinc-400">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>{v.fileCount} files ({formatBytes(v.totalSizeBytes)})</span>
                    <span>
                      {v.contentSummary.lessonCount} lessons · {v.contentSummary.questionCount} questions · {v.contentSummary.abhyasaAnimCount} animations
                    </span>
                    {v.gitCommit && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <GitCommit className="w-3 h-3" />
                        {v.gitCommit}
                      </span>
                    )}
                    {v.gitTag && (
                      <span className="inline-flex items-center gap-1 font-mono text-emerald-700 dark:text-emerald-300">
                        <Tag className="w-3 h-3" />
                        {v.gitTag}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCompareFrom(v.id);
                        setCompareTo('working');
                        setSubTab('compare');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
                    >
                      <FileDiff className="w-3.5 h-3.5" />
                      Diff
                    </button>

                    {overview?.canMutate &&
                      nextStages.map((next) => (
                        <button
                          key={next}
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            next === 'published'
                              ? setPublishCandidate(v)
                              : void handlePromote(v, next)
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-extrabold cursor-pointer disabled:opacity-50 ${
                            next === 'published'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : next === 'approved'
                                ? 'bg-[#007AFF] hover:bg-[#0066D6] text-white'
                                : 'bg-amber-500 hover:bg-amber-600 text-white'
                          }`}
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          {next === 'testing'
                            ? 'Send to Testing'
                            : next === 'approved'
                              ? 'Approve'
                              : next === 'published'
                                ? 'Publish Stable'
                                : `Move to ${STAGE_META[next].label}`}
                        </button>
                      ))}

                    {overview?.canMutate && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleOpenRollbackPreview(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-300 dark:border-blue-500/40 bg-blue-50/70 dark:bg-blue-500/10 font-bold text-blue-800 dark:text-blue-200 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleDeleteDraft(v)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold cursor-pointer disabled:opacity-50"
                        title="Delete non-stable draft"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================= COMPARE TAB ========================= */}
      {subTab === 'compare' && (
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                From Version (Baseline)
              </label>
              <select
                value={compareFrom}
                onChange={(e) => setCompareFrom(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="">Select baseline…</option>
                {overview?.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version} ({v.stage}{v.isAutoBackup ? ' · auto' : ''}) — {v.title}
                  </option>
                ))}
                <option value="working">Current Working Tree</option>
              </select>
            </div>

            <div className="md:col-span-5 space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                To Version (Target)
              </label>
              <select
                value={compareTo}
                onChange={(e) => setCompareTo(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="working">Current Working Tree</option>
                {overview?.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.version} ({v.stage}{v.isAutoBackup ? ' · auto' : ''}) — {v.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                disabled={!compareFrom || !compareTo || busyAction === 'compare'}
                onClick={() => void handleRunCompare()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                <FileDiff className="w-3.5 h-3.5" />
                {busyAction === 'compare' ? 'Comparing…' : 'Compare'}
              </button>
            </div>
          </div>

          {diffResult && (
            <div className="space-y-4">
              {/* Totals Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 p-3">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300">Added</div>
                  <div className="text-lg font-extrabold text-emerald-900 dark:text-emerald-200">
                    {diffResult.totals.added}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-200 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-3">
                  <div className="font-bold text-amber-700 dark:text-amber-300">Modified</div>
                  <div className="text-lg font-extrabold text-amber-900 dark:text-amber-200">
                    {diffResult.totals.modified}
                  </div>
                </div>
                <div className="rounded-lg border border-rose-200 dark:border-rose-700/60 bg-rose-50 dark:bg-rose-950/30 p-3">
                  <div className="font-bold text-rose-700 dark:text-rose-300">Deleted</div>
                  <div className="text-lg font-extrabold text-rose-900 dark:text-rose-200">
                    {diffResult.totals.deleted}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#2C2C2E]/60 p-3">
                  <div className="font-bold text-slate-600 dark:text-zinc-300">Unchanged</div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {diffResult.totals.unchanged}
                  </div>
                </div>
              </div>

              {/* Sanskrit Content-Level Diff Summary */}
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#2C2C2E]/40 p-3.5 space-y-2">
                <div className="text-xs font-extrabold text-slate-800 dark:text-white">
                  Content &amp; Media Changes
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-[11px]">
                  <div className="rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-2">
                    <div className="text-slate-500">Lessons</div>
                    <div className="font-extrabold text-slate-900 dark:text-white">
                      +{diffResult.contentDiff.lessonsAdded.length} / ~{diffResult.contentDiff.lessonsModified.length} / -{diffResult.contentDiff.lessonsDeleted.length}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-2">
                    <div className="text-slate-500">Questions &amp; Answers</div>
                    <div className="font-extrabold text-slate-900 dark:text-white">
                      +{diffResult.contentDiff.questionsAdded.length} / ~{diffResult.contentDiff.questionsModified.length} / -{diffResult.contentDiff.questionsDeleted.length}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-2">
                    <div className="text-slate-500">Animations</div>
                    <div className="font-extrabold text-slate-900 dark:text-white">
                      {diffResult.contentDiff.animationsChanged} changed
                    </div>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-2">
                    <div className="text-slate-500">Illustrations</div>
                    <div className="font-extrabold text-slate-900 dark:text-white">
                      {diffResult.contentDiff.illustrationsChanged} changed
                    </div>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-2">
                    <div className="text-slate-500">Audio Files</div>
                    <div className="font-extrabold text-slate-900 dark:text-white">
                      {diffResult.contentDiff.audioFilesChanged} changed
                    </div>
                  </div>
                </div>
              </div>

              {/* Filterable File Diff List */}
              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'added', 'modified', 'deleted'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDiffFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      diffFilter === st
                        ? 'bg-[#007AFF] text-white border-[#007AFF]'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    {st.charAt(0).toUpperCase() + st.slice(1)}
                  </button>
                ))}
                <select
                  value={diffCategory}
                  onChange={(e) => setDiffCategory(e.target.value)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-200 dark:border-white/10 bg-white dark:bg-[#2C2C2E] text-slate-700 dark:text-zinc-200"
                >
                  <option value="all">All categories</option>
                  <option value="abhyasa-content">Abhyāsa Content</option>
                  <option value="manifest">Manifests</option>
                  <option value="animation">Animations</option>
                  <option value="illustration">Illustrations</option>
                  <option value="audio">Audio</option>
                  <option value="source">Frontend Source</option>
                  <option value="server">Server</option>
                  <option value="shared">Shared</option>
                  <option value="config">Config</option>
                </select>
              </div>

              <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 text-xs">
                {filteredDiffFiles.length === 0 ? (
                  <div className="p-5 text-center text-slate-500 dark:text-zinc-400">
                    No file differences match this filter.
                  </div>
                ) : (
                  filteredDiffFiles.map((f) => (
                    <div
                      key={f.path}
                      className="px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase shrink-0 ${
                            f.status === 'added'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                              : f.status === 'deleted'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                          }`}
                        >
                          {f.status}
                        </span>
                        <span className="font-mono truncate text-slate-800 dark:text-zinc-200">
                          {f.path}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                        {f.category}
                      </span>
                    </div>
                  ))
                )}
              </div>
              {diffResult.truncated && (
                <p className="text-[11px] text-slate-500">
                  Showing first 500 file changes. Narrow down with category filters if needed.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ========================= AUDIT TAB ========================= */}
      {subTab === 'audit' && overview?.canMutate && (
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Immutable Release &amp; Security Audit Log
            </h3>
            <input
              type="text"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Filter by action, version, or user…"
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs w-full sm:w-64"
            />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-white/5 max-h-[500px] overflow-y-auto text-xs">
            {filteredAudit.length === 0 ? (
              <div className="p-6 text-center text-slate-500 dark:text-zinc-400">
                No audit events recorded yet.
              </div>
            ) : (
              filteredAudit.map((entry) => (
                <div key={entry.id} className="py-2.5 space-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                          entry.allowed
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                        }`}
                      >
                        {entry.allowed ? 'ALLOWED' : 'BLOCKED'}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {entry.summary}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {formatDateTime(entry.timestamp)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {entry.actorEmail} ({entry.actorRole}) · {entry.action}
                    {entry.targetVersion ? ` · v${entry.targetVersion}` : ''}
                    {entry.details ? ` — ${entry.details}` : ''}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ========================= CREATE MODAL ========================= */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto"
          onClick={() => !busyAction && setShowCreateModal(false)}
        >
          <form
            onSubmit={(e) => void handleCreateBackup(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Create Backup &amp; Release Snapshot
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="cursor-pointer text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-zinc-300">
                  Version (MAJOR.MINOR.PATCH)
                </label>
                <input
                  type="text"
                  required
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  placeholder="1.9.1"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-mono font-bold"
                />
                {overview && (
                  <div className="flex items-center gap-1 text-[10px]">
                    {(['patch', 'minor', 'major'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setNewVersion(overview.suggestedNext[k])}
                        className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#2C2C2E] text-slate-600 dark:text-zinc-300 font-bold cursor-pointer"
                      >
                        {k}: {overview.suggestedNext[k]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-zinc-300">
                  Initial Stage
                </label>
                <select
                  value={newStage}
                  onChange={(e) => setNewStage(e.target.value as 'development' | 'testing')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
                >
                  <option value="development">Development (Safe draft)</option>
                  <option value="testing">Testing (Ready to test)</option>
                </select>
                <p className="text-[10px] text-slate-500">
                  Must be approved before publishing live.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-zinc-300">
                Release Title
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Abhyāsa 1.10 animations and audio polish"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-600 dark:text-zinc-300">
                Short Summary (shown to users once published)
              </label>
              <textarea
                rows={2}
                value={newSummary}
                onChange={(e) => setNewSummary(e.target.value)}
                placeholder="Concise description of what changed in this release."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-zinc-300">
                  Changes (one per line)
                </label>
                <textarea
                  rows={3}
                  value={newChangesText}
                  onChange={(e) => setNewChangesText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-zinc-300">
                  Fixes (one per line)
                </label>
                <textarea
                  rows={3}
                  value={newFixesText}
                  onChange={(e) => setNewFixesText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={commitGit}
                onChange={(e) => setCommitGit(e.target.checked)}
              />
              Also create a Git commit for this snapshot
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction === 'create'}
                className="px-4 py-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {busyAction === 'create' ? 'Creating Backup…' : 'Save Snapshot'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================= PUBLISH CONFIRM MODAL ========================= */}
      {publishCandidate && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
          onClick={() => !busyAction && setPublishCandidate(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Publish v{publishCandidate.version} to Production?
              </h3>
              <p className="text-xs text-slate-600 dark:text-zinc-300">
                This marks <strong>{publishCandidate.title}</strong> as the live stable release, protects the previous stable backup, tags Git as <code>v{publishCandidate.version}</code>, and notifies users once of the new release.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPublishCandidate(null)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handlePromote(publishCandidate, 'published')}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {busyAction ? 'Publishing…' : 'Confirm Publish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================= ROLLBACK PREVIEW MODAL ========================= */}
      {rollbackPreview && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto"
          onClick={() => !busyAction && setRollbackPreview(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Preview Rollback to v{rollbackPreview.target.version}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {rollbackPreview.target.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRollbackPreview(null)}
                className="cursor-pointer text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              {rollbackPreview.preservedDataNotice}
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs text-center">
              <div className="rounded-lg bg-slate-50 dark:bg-[#2C2C2E] p-2.5">
                <div className="text-slate-500">Restore / Update</div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  {rollbackPreview.filesToRestore.length}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-[#2C2C2E] p-2.5">
                <div className="text-slate-500">Remove</div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  {rollbackPreview.filesToRemove.length}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-[#2C2C2E] p-2.5">
                <div className="text-slate-500">Unchanged</div>
                <div className="text-base font-extrabold text-slate-900 dark:text-white">
                  {rollbackPreview.unchangedFileCount}
                </div>
              </div>
            </div>

            {!rollbackPreview.integrityOk && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-bold text-rose-800">
                Backup integrity check failed ({rollbackPreview.missingObjectCount} missing object(s)). Rollback is disabled.
              </div>
            )}

            {rollbackPreview.totalFilesImpacted > 0 && (
              <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 text-[11px] font-mono">
                {rollbackPreview.filesToRestore.map((f) => (
                  <div key={f.path} className="px-2.5 py-1.5 text-amber-800 dark:text-amber-300 truncate">
                    [{f.action}] {f.path}
                  </div>
                ))}
                {rollbackPreview.filesToRemove.map((f) => (
                  <div key={f.path} className="px-2.5 py-1.5 text-rose-700 dark:text-rose-300 truncate">
                    [remove] {f.path}
                  </div>
                ))}
              </div>
            )}

            <label className="flex items-start gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={rollbackConfirmed}
                disabled={!rollbackPreview.integrityOk}
                onChange={(e) => setRollbackConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I understand a safety backup of the current version will be created automatically before restoring v{rollbackPreview.target.version}.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRollbackPreview(null)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rollbackConfirmed || !rollbackPreview.integrityOk || busyAction === 'rollback'}
                onClick={() => void handleExecuteRollback()}
                className="px-4 py-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {busyAction === 'rollback' ? 'Restoring…' : 'Confirm Rollback'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
