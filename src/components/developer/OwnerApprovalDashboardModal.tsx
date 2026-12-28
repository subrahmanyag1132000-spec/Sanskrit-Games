import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileAudio,
  FileImage,
  History,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldBan,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import type {
  DeveloperSubmission,
  OwnerDailyApprovalDashboardResponse,
  SubmissionStatus,
  TempDeveloperAccessEvaluation,
  TempDeveloperAuditEvent,
} from '../../../shared/tempDeveloperTypes';

type AdminTab = 'review' | 'access' | 'audit';

function statusBadgeClass(status: SubmissionStatus): string {
  switch (status) {
    case 'Draft':
      return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600';
    case 'Submitted':
    case 'Pending Approval':
      return 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700';
    case 'Approved':
      return 'bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700';
    case 'Published':
      return 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700';
    case 'Rejected':
      return 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700';
  }
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const OwnerApprovalDashboardModal: React.FC = () => {
  const {
    showOwnerApprovalDashboard,
    closeOwnerApprovalDashboard,
    isSuperAdmin,
    developerEmail,
    authHeaders,
    refreshContextualMedia,
    refreshPendingApprovalCount,
  } = useDeveloperMode();

  const [activeTab, setActiveTab] = useState<AdminTab>('review');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [submissions, setSubmissions] = useState<DeveloperSubmission[]>([]);
  const [policyEval, setPolicyEval] = useState<TempDeveloperAccessEvaluation | null>(null);
  const [auditLog, setAuditLog] = useState<TempDeveloperAuditEvent[]>([]);
  const [summary, setSummary] = useState<OwnerDailyApprovalDashboardResponse['summary']>({
    total: 0,
    todayCount: 0,
    draftCount: 0,
    pendingApprovalCount: 0,
    approvedReadyCount: 0,
    publishedCount: 0,
    rejectedCount: 0,
    blockedAttemptsCount: 0,
  });

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [rejectDraftReasons, setRejectDraftReasons] = useState<Record<string, string>>({});
  const [batchRejectReason, setBatchRejectReason] = useState('');
  const [showBatchRejectInput, setShowBatchRejectInput] = useState(false);
  const [expiryInput, setExpiryInput] = useState('');
  const [policyNotes, setPolicyNotes] = useState('');

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const loadDashboard = useCallback(async () => {
    if (!showOwnerApprovalDashboard || !isSuperAdmin) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (dateFilter !== 'all') params.set('date', dateFilter);

      const res = await fetch(`/api/dev-staging/admin/dashboard?${params.toString()}`, {
        cache: 'no-store',
        headers: authHeaders(),
      });
      if (!res.ok) {
        setFeedback({ tone: 'err', text: 'Could not load Daily Approval dashboard.' });
        return;
      }
      const data = (await res.json()) as OwnerDailyApprovalDashboardResponse;
      setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
      setPolicyEval(data.policyEvaluation);
      setAuditLog(Array.isArray(data.auditLog) ? data.auditLog : []);
      if (data.summary) setSummary(data.summary);
      if (data.policyEvaluation?.policy) {
        setExpiryInput(toDatetimeLocalValue(data.policyEvaluation.policy.expiresAt));
        setPolicyNotes(data.policyEvaluation.policy.notes || '');
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while refreshing dashboard.' });
    } finally {
      setLoading(false);
    }
  }, [showOwnerApprovalDashboard, isSuperAdmin, statusFilter, dateFilter, authHeaders]);

  useEffect(() => {
    if (showOwnerApprovalDashboard && isSuperAdmin) {
      void loadDashboard();
    }
  }, [showOwnerApprovalDashboard, isSuperAdmin, loadDashboard]);

  const pendingItems = useMemo(
    () => submissions.filter((s) => s.status === 'Pending Approval' || s.status === 'Submitted'),
    [submissions],
  );

  const approvedItems = useMemo(
    () => submissions.filter((s) => s.status === 'Approved'),
    [submissions],
  );

  const handleApproveOne = async (id: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev-staging/admin/submissions/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ note: 'Approved in Daily Review' }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFeedback({ tone: 'err', text: data.error || 'Approval failed.' });
        return;
      }
      await loadDashboard();
      await refreshPendingApprovalCount();
      setFeedback({
        tone: 'ok',
        text: 'Marked Approved (staged). Click "Publish Approved Changes" when ready to push live.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRejectOne = async (id: string) => {
    const reason = (rejectDraftReasons[id] || '').trim();
    if (!reason) {
      setFeedback({ tone: 'err', text: 'Please enter a rejection reason before rejecting.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev-staging/admin/submissions/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ reason }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFeedback({ tone: 'err', text: data.error || 'Rejection failed.' });
        return;
      }
      setRejectDraftReasons((prev) => ({ ...prev, [id]: '' }));
      await loadDashboard();
      await refreshPendingApprovalCount();
      setFeedback({ tone: 'ok', text: 'Submission rejected with feedback.' });
    } finally {
      setBusy(false);
    }
  };

  const handleBatchReview = async (action: 'approve' | 'reject') => {
    if (selectedIds.size === 0) return;
    if (action === 'reject' && !batchRejectReason.trim()) {
      setShowBatchRejectInput(true);
      setFeedback({ tone: 'err', text: 'Enter a rejection reason for the selected batch.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/dev-staging/admin/batch-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          action,
          submissionIds: Array.from(selectedIds),
          reason: action === 'reject' ? batchRejectReason.trim() : 'Batch approved in Daily Review',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; updated?: DeveloperSubmission[] };
      if (!res.ok || !data.ok) {
        setFeedback({ tone: 'err', text: data.error || 'Batch review failed.' });
        return;
      }
      setSelectedIds(new Set());
      setBatchRejectReason('');
      setShowBatchRejectInput(false);
      await loadDashboard();
      await refreshPendingApprovalCount();
      setFeedback({
        tone: 'ok',
        text:
          action === 'approve'
            ? `Batch approved ${data.updated?.length ?? 0} submission(s). Click "Publish Approved Changes" to go live.`
            : `Batch rejected ${data.updated?.length ?? 0} submission(s).`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePublishApproved = async (ids?: string[]) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/dev-staging/admin/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(ids && ids.length > 0 ? { submissionIds: ids } : {}),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        published?: DeveloperSubmission[];
        failed?: Array<{ id: string; error: string }>;
      };
      if (!res.ok || !data.ok) {
        setFeedback({ tone: 'err', text: data.error || 'Publish failed.' });
        return;
      }
      await refreshContextualMedia();
      await loadDashboard();
      await refreshPendingApprovalCount();
      const pubCount = data.published?.length ?? 0;
      const failCount = data.failed?.length ?? 0;
      setFeedback({
        tone: failCount > 0 && pubCount === 0 ? 'err' : 'ok',
        text: `Published ${pubCount} approved submission(s) safely with automatic rollback backups${failCount ? ` (${failCount} failed)` : ''}.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async (id: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev-staging/admin/rollback/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ reason: 'Owner rolled back from Daily Approval Dashboard' }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFeedback({ tone: 'err', text: data.error || 'Rollback failed.' });
        return;
      }
      await refreshContextualMedia();
      await loadDashboard();
      setFeedback({
        tone: 'ok',
        text: 'Rolled back cleanly and restored the previous production asset.',
      });
    } finally {
      setBusy(false);
    }
  };

  const updateAccessPolicy = async (patch: {
    enabled?: boolean;
    revoked?: boolean;
    expiresAt?: string | null;
    notes?: string;
  }) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/dev-staging/admin/access-policy', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        policyEvaluation?: TempDeveloperAccessEvaluation;
      };
      if (!res.ok || !data.ok) {
        setFeedback({ tone: 'err', text: data.error || 'Could not update access policy.' });
        return;
      }
      if (data.policyEvaluation) setPolicyEval(data.policyEvaluation);
      await loadDashboard();
      setFeedback({
        tone: 'ok',
        text: patch.revoked === true
          ? 'Temporary Developer access revoked immediately. Existing submissions remain preserved for review.'
          : patch.revoked === false
            ? 'Temporary Developer access restored.'
            : 'Temporary Developer access policy updated.',
      });
    } finally {
      setBusy(false);
    }
  };

  const applyExpiryPreset = (hoursFromNow: number | 'eod' | 'clear') => {
    if (hoursFromNow === 'clear') {
      setExpiryInput('');
      void updateAccessPolicy({ expiresAt: null });
      return;
    }
    const target = new Date();
    if (hoursFromNow === 'eod') {
      target.setHours(23, 59, 0, 0);
    } else {
      target.setTime(target.getTime() + hoursFromNow * 3600_000);
    }
    setExpiryInput(toDatetimeLocalValue(target.toISOString()));
    void updateAccessPolicy({ expiresAt: target.toISOString(), revoked: false, enabled: true });
  };

  if (!showOwnerApprovalDashboard || !isSuperAdmin) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Developer Submissions – Daily Approval"
    >
      <div className="w-full max-w-6xl max-h-[93vh] rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 bg-amber-50/80 dark:bg-amber-950/35">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-amber-600 text-white">
                OWNER / SUPER ADMIN
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                Developer Submissions – Daily Approval
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Reviewing staging work by <span className="font-bold">rimpacsumsp@gmail.com</span> · Owner: <span className="font-semibold">{developerEmail}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={closeOwnerApprovalDashboard}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
              aria-label="Close Daily Approval Dashboard"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* End-of-Day Summary Strip */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 dark:bg-white/[0.03] border-b border-slate-200 dark:border-white/10 grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
          <div className="rounded-xl bg-white dark:bg-[#171F30] border border-slate-200/80 dark:border-white/10 py-1.5 px-2">
            <div className="text-[10px] font-bold text-slate-500 uppercase">Today</div>
            <div className="text-base font-extrabold text-slate-900 dark:text-white">{summary.todayCount}</div>
          </div>
          <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 py-1.5 px-2">
            <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase">Pending</div>
            <div className="text-base font-extrabold text-amber-800 dark:text-amber-200">{summary.pendingApprovalCount}</div>
          </div>
          <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 py-1.5 px-2">
            <div className="text-[10px] font-bold text-sky-700 dark:text-sky-300 uppercase">Approved Ready</div>
            <div className="text-base font-extrabold text-sky-800 dark:text-sky-200">{summary.approvedReadyCount}</div>
          </div>
          <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 py-1.5 px-2">
            <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">Published</div>
            <div className="text-base font-extrabold text-emerald-800 dark:text-emerald-200">{summary.publishedCount}</div>
          </div>
          <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 py-1.5 px-2">
            <div className="text-[10px] font-bold text-rose-700 dark:text-rose-300 uppercase">Rejected</div>
            <div className="text-base font-extrabold text-rose-800 dark:text-rose-200">{summary.rejectedCount}</div>
          </div>
          <div className="rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/10 py-1.5 px-2">
            <div className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase">Blocked Attempts</div>
            <div className="text-base font-extrabold text-slate-800 dark:text-slate-100">{summary.blockedAttemptsCount}</div>
          </div>
        </div>

        {/* Navigation Tabs + Separate Prominent Publish Approved Button */}
        <div className="px-4 sm:px-6 pt-2.5 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab('review')}
              className={`px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'review'
                  ? 'border-amber-600 text-amber-800 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/30'
                  : 'border-transparent text-slate-600 dark:text-slate-400'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" />
              Daily Review ({submissions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('access')}
              className={`px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'access'
                  ? 'border-amber-600 text-amber-800 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/30'
                  : 'border-transparent text-slate-600 dark:text-slate-400'
              }`}
            >
              {policyEval?.isActive ? (
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              ) : (
                <ShieldBan className="w-4 h-4 text-rose-600" />
              )}
              Temporary Access &amp; Expiry
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'audit'
                  ? 'border-amber-600 text-amber-800 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/30'
                  : 'border-transparent text-slate-600 dark:text-slate-400'
              }`}
            >
              <History className="w-4 h-4" />
              Audit History ({auditLog.length})
            </button>
          </div>

          {/* Separate Explicit Publish Approved Changes Button */}
          <button
            type="button"
            disabled={busy || summary.approvedReadyCount === 0}
            onClick={() => void handlePublishApproved()}
            className="mb-1.5 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-sm disabled:opacity-45 cursor-pointer"
          >
            <Rocket className="w-4 h-4" />
            Publish Approved Changes ({summary.approvedReadyCount})
          </button>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`mx-4 sm:mx-6 mt-3 px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
              feedback.tone === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-200'
            }`}
          >
            <span className="flex items-center gap-2">
              {feedback.tone === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              {feedback.text}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {activeTab === 'review' && (
            <>
              {/* Filter + Batch Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-1.5 text-xs font-bold"
                  >
                    <option value="all">All Statuses</option>
                    <option value="Pending Approval">Pending Approval</option>
                    <option value="Approved">Approved (Ready to Publish)</option>
                    <option value="Published">Published</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Draft">Drafts</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setDateFilter(dateFilter === todayIso ? 'all' : todayIso)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      dateFilter === todayIso
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white dark:bg-[#1B2335] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-white/15'
                    }`}
                  >
                    {dateFilter === todayIso ? `Showing Today (${todayIso})` : 'Filter: Today Only'}
                  </button>
                </div>

                {pendingItems.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedIds(
                          selectedIds.size === pendingItems.length
                            ? new Set()
                            : new Set(pendingItems.map((i) => i.id)),
                        )
                      }
                      className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
                    >
                      {selectedIds.size === pendingItems.length
                        ? 'Clear Batch'
                        : `Select All Pending (${pendingItems.length})`}
                    </button>
                    <button
                      type="button"
                      disabled={busy || selectedIds.size === 0}
                      onClick={() => void handleBatchReview('approve')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve Batch ({selectedIds.size})
                    </button>
                    <button
                      type="button"
                      disabled={busy || selectedIds.size === 0}
                      onClick={() => setShowBatchRejectInput((v) => !v)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject Batch
                    </button>
                  </div>
                )}
              </div>

              {showBatchRejectInput && selectedIds.size > 0 && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={batchRejectReason}
                    onChange={(e) => setBatchRejectReason(e.target.value)}
                    placeholder="Reason for rejecting selected batch..."
                    className="flex-1 min-w-[200px] rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-[#1B2335] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy || !batchRejectReason.trim()}
                    onClick={() => void handleBatchReview('reject')}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Confirm Reject Batch ({selectedIds.size})
                  </button>
                </div>
              )}

              {submissions.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-500 dark:text-slate-400">
                  No submissions match the selected filters.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {submissions.map((sub) => {
                    const isPending =
                      sub.status === 'Pending Approval' || sub.status === 'Submitted';
                    const isApproved = sub.status === 'Approved';
                    const isPublished = sub.status === 'Published';

                    return (
                      <div
                        key={sub.id}
                        className="rounded-2xl border border-slate-200 dark:border-white/10 p-4 bg-white dark:bg-[#171F30] space-y-3"
                      >
                        {/* Top metadata row */}
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            {isPending && (
                              <input
                                type="checkbox"
                                checked={selectedIds.has(sub.id)}
                                onChange={(e) => {
                                  const next = new Set(selectedIds);
                                  if (e.target.checked) next.add(sub.id);
                                  else next.delete(sub.id);
                                  setSelectedIds(next);
                                }}
                                className="mt-1 w-4 h-4 accent-amber-600 cursor-pointer"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${statusBadgeClass(sub.status)}`}
                                >
                                  {sub.status}
                                </span>
                                <span className="text-[11px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                                  {sub.changeType.replace(/_/g, ' ')}
                                </span>
                                {sub.batchId && (
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500">
                                    {sub.batchId}
                                  </span>
                                )}
                              </div>
                              <div className="text-base font-extrabold font-devanagari text-slate-900 dark:text-white mt-1">
                                {sub.sanskritWordOrText}
                                {sub.englishMeaning ? (
                                  <span className="font-sans text-xs font-medium text-slate-500 ml-2">
                                    ({sub.englishMeaning})
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                                <span>By: <strong>{sub.developerEmail}</strong></span>
                                <span>Date: {new Date(sub.submittedAt || sub.createdAt).toLocaleString()}</span>
                                <span className="font-mono">Key: {sub.targetItemKey}</span>
                                {sub.files.length > 0 && (
                                  <span>File: <strong>{sub.files.map((f) => f.originalFilename).join(', ')}</strong></span>
                                )}
                              </div>
                              {sub.notes && (
                                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 italic">
                                  Developer note: “{sub.notes}”
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Explicit Action Buttons */}
                          <div className="flex items-center gap-2 flex-wrap shrink-0">
                            {isPending && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleApproveOne(sub.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Approve
                              </button>
                            )}
                            {isApproved && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePublishApproved([sub.id])}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                              >
                                <Rocket className="w-3.5 h-3.5" />
                                Publish This Item
                              </button>
                            )}
                            {isPublished && sub.canRollback && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleRollback(sub.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200 text-xs font-bold cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Rollback
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Side-by-Side Comparison: Proposed Staged vs Existing Approved */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {/* Proposed Staged */}
                          <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/25 p-3 space-y-2">
                            <div className="text-[11px] font-extrabold uppercase text-indigo-700 dark:text-indigo-300">
                              Proposed Staged Change
                            </div>
                            {sub.files.map((f) => (
                              <div key={f.fileId} className="space-y-1.5">
                                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                  {f.kind === 'audio' ? (
                                    <FileAudio className="w-3.5 h-3.5 text-indigo-600" />
                                  ) : (
                                    <FileImage className="w-3.5 h-3.5 text-indigo-600" />
                                  )}
                                  {f.originalFilename} ({Math.round(f.sizeBytes / 1024)} KB)
                                </div>
                                {f.previewUrl &&
                                  (f.kind === 'audio' ? (
                                    <audio controls src={f.previewUrl} className="w-full h-9" />
                                  ) : f.kind === 'video' ? (
                                    <video
                                      controls
                                      loop
                                      muted
                                      src={f.previewUrl}
                                      className="w-full max-h-36 rounded-lg bg-black object-contain"
                                    />
                                  ) : (
                                    <img
                                      src={f.previewUrl}
                                      alt={f.originalFilename}
                                      className="w-full max-h-36 rounded-lg object-contain bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10"
                                    />
                                  ))}
                              </div>
                            ))}
                            {sub.proposedContent && (
                              <div className="text-xs space-y-1 text-slate-700 dark:text-slate-200">
                                <div><strong>Category:</strong> {sub.proposedContent.category}</div>
                                <div><strong>Title:</strong> {sub.proposedContent.title}</div>
                                <div className="font-devanagari"><strong>Sanskrit:</strong> {sub.proposedContent.sanskritText}</div>
                                <div><strong>Meaning:</strong> {sub.proposedContent.englishMeaning}</div>
                                {(sub.proposedContent.singularForm || sub.proposedContent.pluralForm) && (
                                  <div className="font-devanagari">
                                    <strong>एकवचनम् / बहुवचनम्:</strong> {sub.proposedContent.singularForm || '—'} / {sub.proposedContent.pluralForm || '—'}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Existing Approved Asset */}
                          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3 space-y-2">
                            <div className="text-[11px] font-extrabold uppercase text-slate-500 dark:text-slate-400">
                              Existing Approved Asset (Production)
                            </div>
                            {sub.existingAsset?.existingAudioUrl ? (
                              <div className="space-y-1">
                                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                  Current Audio ({sub.existingAsset.existingAudioSource})
                                </div>
                                <audio
                                  controls
                                  src={sub.existingAsset.existingAudioUrl}
                                  className="w-full h-9"
                                />
                              </div>
                            ) : (
                              <div className="text-xs text-slate-500">
                                No existing audio mapped on this slot (will add safely without deleting existing files).
                              </div>
                            )}
                            {sub.existingAsset?.existingVisualUrl && (
                              <img
                                src={sub.existingAsset.existingVisualUrl}
                                alt="Existing visual"
                                className="w-full max-h-36 rounded-lg object-contain bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10"
                              />
                            )}
                          </div>
                        </div>

                        {/* Individual Rejection Control for Pending/Approved */}
                        {(isPending || isApproved) && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-white/10">
                            <input
                              type="text"
                              value={rejectDraftReasons[sub.id] || ''}
                              onChange={(e) =>
                                setRejectDraftReasons((prev) => ({ ...prev, [sub.id]: e.target.value }))
                              }
                              placeholder="Optional rejection reason (required if clicking Reject)..."
                              className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleRejectOne(sub.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-200 text-xs font-bold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        )}

                        {sub.rejectionReason && (
                          <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800">
                            <strong>Rejection Reason:</strong> {sub.rejectionReason}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'access' && policyEval && (
            <div className="max-w-2xl space-y-5">
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-5 bg-slate-50/70 dark:bg-white/[0.03] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase text-slate-500">
                      Temporary Developer Account
                    </div>
                    <div className="text-base font-extrabold text-slate-900 dark:text-white">
                      {policyEval.policy.email}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-xl text-xs font-extrabold uppercase border ${
                      policyEval.isActive
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700'
                        : 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700'
                    }`}
                  >
                    Status: {policyEval.reason}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {policyEval.policy.revoked || !policyEval.policy.enabled ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void updateAccessPolicy({ revoked: false, enabled: true })}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Restore Temporary Access
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void updateAccessPolicy({ revoked: true, enabled: false })}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      <ShieldBan className="w-4 h-4" />
                      Revoke Access Immediately
                    </button>
                  )}
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Revoking or letting access expire immediately blocks all new uploads, edits, and submissions while keeping all previously submitted work safe for your review and publishing.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-5 bg-white dark:bg-[#171F30] space-y-3.5">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                  <Clock className="w-4 h-4 text-amber-600" />
                  Access Expiry Date &amp; Time
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="datetime-local"
                    value={expiryInput}
                    onChange={(e) => setExpiryInput(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-xs sm:text-sm"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void updateAccessPolicy({
                        expiresAt: expiryInput ? new Date(expiryInput).toISOString() : null,
                        notes: policyNotes,
                      })
                    }
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    Save Expiry
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyExpiryPreset('eod')}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                  >
                    End of Today
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyExpiryPreset(24)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                  >
                    +24 Hours
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyExpiryPreset(72)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                  >
                    +3 Days
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyExpiryPreset(168)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                  >
                    +7 Days
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyExpiryPreset('clear')}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
                  >
                    No Expiry
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="space-y-2">
              {auditLog.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-500">
                  No audit events recorded yet.
                </div>
              ) : (
                auditLog.map((ev) => (
                  <div
                    key={ev.id}
                    className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-start justify-between gap-2 ${
                      ev.allowed
                        ? 'bg-white dark:bg-[#171F30] border-slate-200 dark:border-white/10'
                        : 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            ev.allowed
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {ev.allowed ? 'ALLOWED' : 'BLOCKED'}
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-100">
                          {ev.action.replace(/_/g, ' ')}
                        </span>
                        <span className="text-slate-500">
                          by <strong>{ev.actorEmail}</strong> ({ev.actorRole})
                        </span>
                      </div>
                      <div className="text-slate-700 dark:text-slate-300">{ev.summary}</div>
                      {ev.reason && (
                        <div className="text-[11px] text-rose-700 dark:text-rose-300">
                          Reason: {ev.reason}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">
                      {new Date(ev.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
