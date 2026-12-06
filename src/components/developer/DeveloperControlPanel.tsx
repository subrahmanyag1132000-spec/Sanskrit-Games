import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Download,
  FileAudio,
  FileImage,
  Gamepad2,
  Globe,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mic,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Square,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  DevGameConfig,
  DevModuleId,
  DevSanskritContentItem,
  DevSectionMeta,
} from '../../../shared/developerTypes';
import { clearClientTtsCache } from '../../utils/sound';
import { AdminAbhyasaManager } from '../abhyasa/AdminAbhyasaManager';
import { AdminLearnerAnalyticsPanel } from '../admin/AdminLearnerAnalyticsPanel';
import { VoiceRecordingStudio } from './VoiceRecordingStudio';
import {
  DevAccountSecurityView,
  DevGameManagerView,
  DevMediaManagerView,
  DevOverviewView,
  DevSanskritContentEditorView,
  DevSectionManagerView,
  DevSiteSettingsView,
  DevTopicManagerView,
  type DevOverviewData,
  type ExerciseWithValidation,
} from './DeveloperContentManagers';

interface DeveloperControlPanelProps {
  onBackHome: () => void;
  initialModule?: DevModuleId;
  onPublishedSiteConfigChanged?: () => void;
}

interface AuthStatusPayload {
  setupRequired: boolean;
  legacyAdminDetected: boolean;
  hasRecoveryConfigured: boolean;
  recoveryHint: string | null;
  accountCreatedAt: string | null;
  lastLoginAt: string | null;
}

interface AiAudioAssetRow {
  id: string;
  sourceText: string;
  languageCode: string;
  kind: string;
  priority: number;
  category: string;
  voiceName: string;
  fileLocation: string | null;
  fileSizeBytes: number;
  generationStatus: string;
  approvalStatus: string;
  audioVersion: number;
}

const MODULES: Array<{
  id: DevModuleId;
  label: string;
  shortLabel: string;
  group: 'Core' | 'Content' | 'Learners' | 'System';
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Dashboard Overview', shortLabel: 'Overview', group: 'Core', icon: LayoutDashboard },
  { id: 'voice-studio', label: 'Audio Recording Studio', shortLabel: 'Voice Studio', group: 'Core', icon: Mic },
  { id: 'sections', label: 'Section Manager', shortLabel: 'Sections', group: 'Content', icon: Layers },
  { id: 'topics', label: 'Topic Manager', shortLabel: 'Topics', group: 'Content', icon: BookOpenCheck },
  { id: 'qa-editor', label: 'Question & Answer Editor', shortLabel: 'Q & A', group: 'Content', icon: BookOpen },
  { id: 'media-manager', label: 'Image & Video Manager', shortLabel: 'Media', group: 'Content', icon: FileImage },
  { id: 'sanskrit-content', label: 'Sanskrit Content Editor', shortLabel: 'Sanskrit', group: 'Content', icon: Sliders },
  { id: 'exercises', label: 'Exercise Manager', shortLabel: 'Exercises', group: 'Content', icon: CheckCircle2 },
  { id: 'games', label: 'Game Manager', shortLabel: 'Games', group: 'Content', icon: Gamepad2 },
  { id: 'learners', label: 'Learner & Progress', shortLabel: 'Learners', group: 'Learners', icon: Users },
  { id: 'leaderboard-challenges', label: 'Leaderboard & Challenges', shortLabel: 'Ranks', group: 'Learners', icon: Trophy },
  { id: 'audio-library', label: 'Audio Asset Library (AI)', shortLabel: 'AI Audio', group: 'System', icon: FileAudio },
  { id: 'site-settings', label: 'Website Appearance', shortLabel: 'Site', group: 'System', icon: Globe },
  { id: 'account-security', label: 'Account & Security', shortLabel: 'Security', group: 'System', icon: KeyRound },
];

// ============================================================================
// Embedded AI Audio Library Manager (Preserves Existing Approved Kore Library)
// ============================================================================

const DevAiAudioLibraryView: React.FC<{
  authHeaders: () => Record<string, string>;
}> = ({ authHeaders }) => {
  const [assets, setAssets] = useState<AiAudioAssetRow[]>([]);
  const [search, setSearch] = useState('');
  const [approvalFilter, setApprovalFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (approvalFilter !== 'all') qs.set('approval', approvalFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await fetch(`/api/admin/audio/assets?${qs.toString()}`, { headers: authHeaders() });
      if (!res.ok) throw new Error('Failed to load AI audio library.');
      const data = await res.json();
      setAssets(Array.isArray(data.assets) ? data.assets : []);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Load failed.' });
    } finally {
      setLoading(false);
    }
  }, [authHeaders, approvalFilter, search]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const handlePreview = async (id: string) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (playingId === id) {
      setPlayingId(null);
      return;
    }
    setPlayingId(id);
    try {
      const res = await fetch(`/api/admin/audio/assets/${id}/preview`, { headers: authHeaders() });
      if (!res.ok) throw new Error('No stored audio file for this asset yet.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const el = new Audio(url);
      audioRef.current = el;
      el.onended = () => {
        URL.revokeObjectURL(url);
        setPlayingId(null);
      };
      el.onerror = () => {
        URL.revokeObjectURL(url);
        setPlayingId(null);
      };
      await el.play();
    } catch (err) {
      setPlayingId(null);
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Preview failed.' });
    }
  };

  const handleDownload = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/audio/assets/${id}/download`, { headers: authHeaders() });
      if (!res.ok) throw new Error('Audio file not stored yet.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${id}.wav`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Download failed.' });
    }
  };

  const handleApproveReject = async (id: string, action: 'approve' | 'reject') => {
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/audio/assets/${id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed.');
      clearClientTtsCache();
      await loadAssets();
      setMsg({ kind: 'ok', text: `Asset ${action === 'approve' ? 'approved' : 'marked rejected'}.` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const handleExportMissing = async () => {
    try {
      const res = await fetch('/api/admin/audio/export-missing?format=csv', { headers: authHeaders() });
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shabdafun-missing-sanskrit-audio.csv';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Export failed.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileAudio className="w-5 h-5 text-[#007AFF]" />
            Approved AI Audio Asset Library (Kore)
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Permanently stored approved Kore AI recordings · Preserved separately from your custom Voice Recording Studio clips
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportMissing()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Missing CSV
          </button>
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

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={approvalFilter}
          onChange={(e) => setApprovalFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
        >
          <option value="all">All Approval States</option>
          <option value="approved">Approved</option>
          <option value="pending_review">Pending Review</option>
          <option value="unreviewed">Unreviewed</option>
          <option value="rejected">Rejected</option>
        </select>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Sanskrit word or lesson..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
          />
        </div>
      </div>

      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden">
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#2C2C2E] text-slate-500 text-[11px] uppercase font-bold sticky top-0">
              <tr>
                <th className="px-3.5 py-2.5">Text / Category</th>
                <th className="px-3.5 py-2.5">Voice</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/10">
              {assets.slice(0, 120).map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                  <td className="px-3.5 py-2.5 max-w-xs">
                    <div className="font-devanagari font-bold text-slate-900 dark:text-white truncate">
                      {a.sourceText}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      P{a.priority} · {a.category} · {a.languageCode}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 font-bold text-slate-600 dark:text-zinc-300">
                    {a.voiceName}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span className="font-bold text-slate-700 dark:text-zinc-200">
                      {a.approvalStatus}
                    </span>
                    <span className="text-[10px] text-slate-400 block">{a.generationStatus}</span>
                  </td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {a.fileLocation && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handlePreview(a.id)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 cursor-pointer"
                            title="Preview"
                          >
                            {playingId === a.id ? (
                              <Square className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownload(a.id)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 cursor-pointer"
                            title="Download"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {a.fileLocation && a.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => void handleApproveReject(a.id, 'approve')}
                          className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                          title="Approve"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {a.fileLocation && a.approvalStatus !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => void handleApproveReject(a.id, 'reject')}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Reject"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Main Developer Control Panel Component (Auth Gate + 14-Module Shell)
// ============================================================================

export const DeveloperControlPanel: React.FC<DeveloperControlPanelProps> = ({
  onBackHome,
  initialModule = 'overview',
  onPublishedSiteConfigChanged,
}) => {
  // Strictly in-memory Bearer token (never persisted to localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [devUsername, setDevUsername] = useState<string>('');
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Setup / Login / Recovery form state
  const [authMode, setAuthMode] = useState<'login' | 'recover'>('login');
  const [usernameInput, setUsernameInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [recoveryHintInput, setRecoveryHintInput] = useState('');
  const [recoveryAnswerInput, setRecoveryAnswerInput] = useState('');

  // Active Module & Shared Loaded Data
  const [activeModule, setActiveModule] = useState<DevModuleId>(initialModule);
  const [overview, setOverview] = useState<DevOverviewData | null>(null);
  const [sections, setSections] = useState<DevSectionMeta[]>([]);
  const [exercisesWithVal, setExercisesWithVal] = useState<ExerciseWithValidation[]>([]);
  const [sanskritContent, setSanskritContent] = useState<DevSanskritContentItem[]>([]);
  const [games, setGames] = useState<DevGameConfig[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  const authHeaders = useCallback((): Record<string, string> => {
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [token]);

  const fetchAuthStatus = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/dev/auth/status', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as AuthStatusPayload;
        setAuthStatus(data);
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAuthStatus();
  }, [fetchAuthStatus]);

  const handleSessionExpired = useCallback(() => {
    setToken(null);
    setDevUsername('');
    setAuthError('Your developer session expired. Please sign in again.');
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!token) return;
    setDataLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [ovRes, secRes, exRes, cntRes, gameRes] = await Promise.all([
        fetch('/api/dev/overview', { headers }),
        fetch('/api/dev/sections', { headers }),
        fetch('/api/admin/abhyasa/exercises', { headers }),
        fetch('/api/dev/sanskrit-content', { headers }),
        fetch('/api/dev/games', { headers }),
      ]);

      if (ovRes.status === 401 || secRes.status === 401) {
        handleSessionExpired();
        return;
      }

      if (ovRes.ok) setOverview(await ovRes.json());
      if (secRes.ok) {
        const d = await secRes.json();
        setSections(Array.isArray(d.sections) ? d.sections : []);
      }
      if (exRes.ok) {
        const d = await exRes.json();
        setExercisesWithVal(Array.isArray(d.items) ? d.items : []);
      }
      if (cntRes.ok) {
        const d = await cntRes.json();
        setSanskritContent(Array.isArray(d.items) ? d.items : []);
      }
      if (gameRes.ok) {
        const d = await gameRes.json();
        setGames(Array.isArray(d.games) ? d.games : []);
      }
    } finally {
      setDataLoading(false);
    }
  }, [token, handleSessionExpired]);

  useEffect(() => {
    if (token) {
      void loadWorkspaceData();
    }
  }, [token, loadWorkspaceData]);

  const handleFirstTimeSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/dev/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          pin: pinInput.trim(),
          confirmPin: confirmPinInput.trim(),
          recoveryHint: recoveryHintInput.trim(),
          recoveryAnswer: recoveryAnswerInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Setup failed.');
      setToken(data.token);
      setDevUsername(data.username || usernameInput.trim());
      setPinInput('');
      setConfirmPinInput('');
      setRecoveryAnswerInput('');
      await fetchAuthStatus();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not complete setup.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/dev/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          pin: pinInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sign-in failed.');
      setToken(data.token);
      setDevUsername(data.username || usernameInput.trim());
      setPinInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Incorrect credentials.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRecoverPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/dev/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          recoveryAnswer: recoveryAnswerInput.trim(),
          newPin: pinInput.trim(),
          confirmNewPin: confirmPinInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Recovery failed.');
      setToken(data.token);
      setDevUsername(data.username || usernameInput.trim());
      setPinInput('');
      setConfirmPinInput('');
      setRecoveryAnswerInput('');
      setAuthMode('login');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Account recovery failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/dev/auth/logout', { method: 'POST', headers: authHeaders() });
    } catch {
      // Ignore network errors on logout
    }
    setToken(null);
    setDevUsername('');
    setPinInput('');
    setConfirmPinInput('');
  };

  const exercises = useMemo(
    () => exercisesWithVal.map((item) => item.exercise),
    [exercisesWithVal],
  );

  // =========================================================================
  // Unauthenticated Gate: First-Time Developer Setup / Login / PIN Recovery
  // =========================================================================
  if (!token) {
    return (
      <div className="max-w-lg mx-auto py-4 sm:py-8 space-y-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/12 text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to ShabdaFun
        </button>

        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/12 rounded-2xl p-6 sm:p-7 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#007AFF]" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                {authLoading
                  ? 'Checking Developer Security...'
                  : authStatus?.setupRequired
                    ? 'First-Time Developer Account Setup'
                    : authMode === 'recover'
                      ? 'Recover Developer 6-Digit PIN'
                      : 'ShabdaFun Developer Control Panel'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
                {authStatus?.setupRequired
                  ? 'Create your private owner username, 6-digit numeric PIN, and recovery passphrase. This one-time setup protects all content, voice recordings, and site settings.'
                  : authMode === 'recover'
                    ? 'Verify your username and recovery passphrase to set a new 6-digit PIN.'
                    : 'Sign in with your developer username and 6-digit numeric PIN.'}
              </p>
            </div>
          </div>

          {authError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:text-rose-200">
              {authError}
            </div>
          )}

          {authLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">Connecting...</div>
          ) : authStatus?.setupRequired ? (
            <form onSubmit={(e) => void handleFirstTimeSetup(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Developer Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="e.g. shabdafun_owner"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    6-Digit Numeric PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-mono tracking-[0.25em] text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Confirm 6-Digit PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-mono tracking-[0.25em] text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Account Recovery Question / Hint
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={recoveryHintInput}
                  onChange={(e) => setRecoveryHintInput(e.target.value)}
                  placeholder="e.g. Favorite Sanskrit shloka or city name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Recovery Passphrase / Answer (Hashed)
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={recoveryAnswerInput}
                  onChange={(e) => setRecoveryAnswerInput(e.target.value)}
                  placeholder="Enter a secret phrase only you know"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting || pinInput.length !== 6 || confirmPinInput.length !== 6}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                {authSubmitting ? 'Creating Secure Account...' : 'Create Developer Account & Enter'}
              </button>
            </form>
          ) : authMode === 'recover' ? (
            <form onSubmit={(e) => void handleRecoverPin(e)} className="space-y-3.5">
              {authStatus?.recoveryHint && (
                <div className="rounded-xl bg-slate-50 dark:bg-[#2C2C2E] px-3.5 py-2.5 text-xs text-slate-700 dark:text-zinc-200">
                  Recovery Hint: <strong>{authStatus.recoveryHint}</strong>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Developer Username
                </label>
                <input
                  type="text"
                  required
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Recovery Passphrase
                </label>
                <input
                  type="password"
                  required
                  value={recoveryAnswerInput}
                  onChange={(e) => setRecoveryAnswerInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    New 6-Digit PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-mono tracking-widest"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Confirm PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-mono tracking-widest"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={authSubmitting || pinInput.length !== 6 || confirmPinInput.length !== 6}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#007AFF] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {authSubmitting ? 'Resetting...' : 'Reset 6-Digit PIN'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
                >
                  Back
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={(e) => void handleLogin(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Developer Username
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Enter your username"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  6-Digit Numeric PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  autoComplete="current-password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-sm font-mono tracking-[0.25em] text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting || !usernameInput.trim() || pinInput.length !== 6}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                {authSubmitting ? 'Verifying...' : 'Sign In to Developer Panel'}
              </button>

              {authStatus?.hasRecoveryConfigured && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('recover');
                      setAuthError(null);
                      setPinInput('');
                    }}
                    className="text-xs font-bold text-[#007AFF] hover:underline cursor-pointer"
                  >
                    Forgot 6-Digit PIN? Recover Account
                  </button>
                </div>
              )}
            </form>
          )}

          <div className="rounded-xl bg-slate-50 dark:bg-[#2C2C2E] px-3.5 py-2.5 text-[11px] text-slate-500 dark:text-zinc-400 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Protected by salted cryptographic hashing, in-memory signed sessions, and automatic lockout after repeated failed attempts.
            </span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // Authenticated 14-Module Responsive Developer Dashboard
  // =========================================================================
  const activeMeta = MODULES.find((m) => m.id === activeModule) ?? MODULES[0];

  return (
    <div className="space-y-4">
      {/* Compact Workspace Top Bar */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#2C2C2E] text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Exit
          </button>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              ShabdaFun Developer Control Panel
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
              Signed in as <strong>{devUsername}</strong> · {activeMeta.label}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadWorkspaceData()}
            disabled={dataLoading}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Sync</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-extrabold text-rose-700 dark:text-rose-300 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Compact Module Switcher */}
      <div className="lg:hidden space-y-2">
        <select
          value={activeModule}
          onChange={(e) => setActiveModule(e.target.value as DevModuleId)}
          aria-label="Select Developer Module"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] text-sm font-extrabold text-slate-900 dark:text-white"
        >
          {MODULES.map((mod, idx) => (
            <option key={mod.id} value={mod.id}>
              {idx + 1}. {mod.label}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {MODULES.slice(0, 6).map((mod) => {
            const Icon = mod.icon;
            const active = activeModule === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setActiveModule(mod.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#007AFF] text-white'
                    : 'bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {mod.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Sidebar + Main Module Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <aside className="hidden lg:block lg:col-span-3 bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-2.5 space-y-3 sticky top-16">
          {(['Core', 'Content', 'Learners', 'System'] as const).map((group) => (
            <div key={group} className="space-y-0.5">
              <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                {group}
              </div>
              {MODULES.filter((m) => m.group === group).map((mod) => {
                const Icon = mod.icon;
                const active = activeModule === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setActiveModule(mod.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#007AFF] text-white'
                        : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-[#2C2C2E]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{mod.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        <div className="lg:col-span-9 min-w-0">
          {activeModule === 'overview' && (
            <DevOverviewView
              overview={overview}
              onNavigate={setActiveModule}
              onRefresh={() => void loadWorkspaceData()}
              loading={dataLoading}
            />
          )}

          {activeModule === 'voice-studio' && (
            <VoiceRecordingStudio
              authHeaders={authHeaders}
              exercises={exercises}
              sanskritContent={sanskritContent}
              onRefreshAll={() => void loadWorkspaceData()}
            />
          )}

          {activeModule === 'sections' && (
            <DevSectionManagerView
              authHeaders={authHeaders}
              sections={sections}
              exercises={exercisesWithVal}
              onRefresh={() => {
                void loadWorkspaceData();
                onPublishedSiteConfigChanged?.();
              }}
            />
          )}

          {activeModule === 'topics' && (
            <DevTopicManagerView
              authHeaders={authHeaders}
              exercises={exercisesWithVal}
              onRefresh={() => void loadWorkspaceData()}
              onOpenQaEditor={() => setActiveModule('qa-editor')}
              onOpenVoiceStudio={() => setActiveModule('voice-studio')}
              mode="topics"
            />
          )}

          {activeModule === 'qa-editor' && (
            <AdminAbhyasaManager token={token} onSessionExpired={handleSessionExpired} />
          )}

          {activeModule === 'media-manager' && (
            <DevMediaManagerView authHeaders={authHeaders} />
          )}

          {activeModule === 'sanskrit-content' && (
            <DevSanskritContentEditorView
              authHeaders={authHeaders}
              items={sanskritContent}
              onRefresh={() => void loadWorkspaceData()}
            />
          )}

          {activeModule === 'exercises' && (
            <DevTopicManagerView
              authHeaders={authHeaders}
              exercises={exercisesWithVal}
              onRefresh={() => void loadWorkspaceData()}
              onOpenQaEditor={() => setActiveModule('qa-editor')}
              onOpenVoiceStudio={() => setActiveModule('voice-studio')}
              mode="exercises"
            />
          )}

          {activeModule === 'games' && (
            <DevGameManagerView
              authHeaders={authHeaders}
              games={games}
              onRefresh={() => {
                void loadWorkspaceData();
                onPublishedSiteConfigChanged?.();
              }}
            />
          )}

          {activeModule === 'learners' && <AdminLearnerAnalyticsPanel mode="learners" />}

          {activeModule === 'leaderboard-challenges' && (
            <AdminLearnerAnalyticsPanel mode="leaderboard-challenges" />
          )}

          {activeModule === 'audio-library' && (
            <DevAiAudioLibraryView authHeaders={authHeaders} />
          )}

          {activeModule === 'site-settings' && (
            <DevSiteSettingsView
              authHeaders={authHeaders}
              onPublishedSiteConfigChanged={onPublishedSiteConfigChanged}
            />
          )}

          {activeModule === 'account-security' && (
            <DevAccountSecurityView
              authHeaders={authHeaders}
              currentUsername={devUsername}
              onTokenRotated={(newToken, newUser) => {
                setToken(newToken);
                setDevUsername(newUser);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
