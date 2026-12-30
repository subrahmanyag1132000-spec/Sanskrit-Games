import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Bell,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Eye,
  FileAudio,
  FileImage,
  Gamepad2,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mic,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import type {
  DevGameConfig,
  DevModuleId,
  DevSanskritContentItem,
  DevSectionMeta,
} from '../../../shared/developerTypes';
import {
  clearClientTtsCache,
  runDeveloperPlaybackBenchmark,
  type BenchmarkScenarioResult,
} from '../../utils/sound';
import {
  clearAudioPlaybackMetrics,
  getAudioDiagSummary,
  getAudioPlaybackMetrics,
  subscribeAudioPlaybackMetrics,
  type AudioDiagSummary,
  type AudioPlaybackMetric,
} from '../../utils/audioDiagnostics';
import { AdminAbhyasaManager } from '../abhyasa/AdminAbhyasaManager';
import { AdminLearnerAnalyticsPanel } from '../admin/AdminLearnerAnalyticsPanel';
import { VoiceRecordingStudio } from './VoiceRecordingStudio';
import { DeveloperQuestionPreview } from './DeveloperQuestionPreview';
import { VersionControlPanel } from './VersionControlPanel';
import { getRunningAppVersion } from '../../utils/appVersion';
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
  contentType?: string;
  priority: number;
  category: string;
  section?: string;
  emotion?: string;
  voiceName: string;
  storageFolder?: string;
  filename?: string | null;
  fileLocation: string | null;
  fileSizeBytes: number;
  durationSec?: number | null;
  generationStatus: string;
  approvalStatus: string;
  audioVersion: number;
  needsRegeneration?: boolean;
  pendingReplacementReason?: string | null;
}

interface SectionAudioSummaryRow {
  sectionName: string;
  total: number;
  existingValid: number;
  completed: number;
  pending: number;
  generating: number;
  failed: number;
  completionPct: number;
  assignedEmotions: string[];
  queueStatus: 'idle' | 'queued' | 'running' | 'paused' | 'completed' | 'failed';
}

const EMOTION_PROFILE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'default', label: 'Default (Vocab)' },
  { value: 'happy', label: 'Happy (Praise)' },
  { value: 'excited', label: 'Excited (Milestone)' },
  { value: 'gentle', label: 'Gentle (Instruction)' },
  { value: 'curious', label: 'Curious (Question)' },
  { value: 'storytelling', label: 'Storytelling (Shloka)' },
  { value: 'encouraging', label: 'Encouraging (Retry)' },
  { value: 'playful', label: 'Playful (Frog)' },
  { value: 'surprised', label: 'Surprised (Wonder)' },
  { value: 'serious', label: 'Serious (Sutra)' },
];

interface PronunciationQualityFlaggedRow {
  assetId: string;
  sourceText: string;
  contentType: string;
  section: string;
  emotion: string;
  approvalStatus: string;
  overallScore: number;
  passed: boolean;
  needsReview: boolean;
  issuesDetected: string[];
  suggestedCorrections: string[];
}

interface PronunciationQualityReportPayload {
  evaluatedAt: string;
  passThreshold: number;
  evaluationMode: 'acoustic-siksha-dsp' | 'hybrid-dsp-multimodal';
  multimodalEvaluatedCount: number;
  totalTested: number;
  passedCount: number;
  needsReviewCount: number;
  averageScore: number;
  passRatePercent: number;
  flaggedItems: PronunciationQualityFlaggedRow[];
}

interface DevBulkQueueStatus {
  status: 'idle' | 'running' | 'paused' | 'completed';
  mode?: 'manual' | 'single-section' | 'all-sections' | 'auto-sync' | 'selected';
  scope:
    | 'all-sanskrit'
    | 'missing-sanskrit'
    | 'failed'
    | 'feedback'
    | 'sample'
    | 'section'
    | 'selected'
    | 'auto-sync';
  workerActive: boolean;
  concurrency: 1 | 2;
  onlySanskrit: boolean;
  activeSection?: string | null;
  sectionOrder?: string[];
  completedSections?: string[];
  wasResumedAfterRestart?: boolean;
  totalQueued: number;
  cursorIndex: number;
  completedCount: number;
  skippedCount: number;
  failedCount: number;
  remainingCount: number;
  progressPercent: number;
  currentAssetIds: string[];
  currentSourceTexts: string[];
  failedItems: Array<{ assetId: string; sourceText: string; message: string; at: string }>;
}

interface DevAudioOverviewPayload {
  counts: {
    total: number;
    approved: number;
    pendingReview: number;
    missing: number;
    failed: number;
  };
  storageSummary?: {
    storageRoot: string;
    totalStoredOnDisk: number;
    totalStorageBytes?: number;
    totalDurationSec?: number;
    manifestUrl?: string;
  };
  sanskritSummary?: {
    totalSanskrit: number;
    totalSanskritStored: number;
    totalSanskritVexyl?: number;
    totalSanskritGenerating?: number;
    totalSanskritPending: number;
    totalSanskritFailed: number;
    replacedGoogleRecordings?: number;
    overallCompletionPercent?: number;
    byContentType: Record<string, { total: number; stored: number; pending: number; failed: number }>;
  };
  migrationSummary?: {
    soleProvider: string;
    voiceIdentity: string;
    googleTtsDisabled: boolean;
    googleRecordingsRemaining: number;
    replacedGoogleRecordings: number;
    removedGoogleFiles: number;
    vexylGeneratedRecordings: number;
    currentlyGenerating: number;
    overallCompletionPercent: number;
  };
  sections?: SectionAudioSummaryRow[];
  unreadNotifications?: number;
  bulkQueue?: DevBulkQueueStatus;
  zipExport?: {
    exists: boolean;
    fileCount: number;
    totalBytes: number;
    createdAt: string | null;
    downloadEndpoint: string;
  };
}

interface DevVerificationReport {
  verifiedAt: string;
  totalCatalogEntries: number;
  totalSanskritEntries: number;
  validStoredFiles: number;
  validSanskritStoredFiles: number;
  vexylStoredFiles?: number;
  googleRecordingsRemaining?: number;
  corruptFiles: Array<{ assetId: string; fileLocation: string; reason: string }>;
  missingFiles: number;
  failedItems: number;
  pendingItems: number;
  totalStorageBytes: number;
  totalDurationSec: number;
}

function formatAudioBytes(bytes: number | undefined | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatAudioDuration(sec: number | undefined | null): string {
  if (!sec || sec <= 0) return '—';
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}m ${rem}s`;
}

const MODULES: Array<{
  id: DevModuleId;
  label: string;
  shortLabel: string;
  group: 'Core' | 'Content' | 'Learners' | 'System';
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Dashboard Overview', shortLabel: 'Overview', group: 'Core', icon: LayoutDashboard },
  { id: 'question-preview', label: 'Preview Question', shortLabel: 'Preview', group: 'Core', icon: Eye },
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
  { id: 'versions', label: 'Version Control & Backups', shortLabel: 'Versions', group: 'System', icon: GitBranch },
  { id: 'account-security', label: 'Account & Security', shortLabel: 'Security', group: 'System', icon: KeyRound },
];

// ============================================================================
// Embedded AI Audio Library Manager (VEXYL Aryan Bulk Library + Approved Audio)
// ============================================================================

const DevAiAudioLibraryView: React.FC<{
  authHeaders: () => Record<string, string>;
}> = ({ authHeaders }) => {
  const {
    audioNotifications,
    unreadAudioNotifications,
    webPushConfigured,
    browserNotificationPermission,
    refreshAudioNotifications,
    markAudioNotificationsRead,
    clearAudioNotifications,
    requestBrowserNotificationPermission,
  } = useDeveloperMode();

  const [assets, setAssets] = useState<AiAudioAssetRow[]>([]);
  const [overview, setOverview] = useState<DevAudioOverviewPayload | null>(null);
  const [sections, setSections] = useState<SectionAudioSummaryRow[]>([]);
  const [bulkQueue, setBulkQueue] = useState<DevBulkQueueStatus | null>(null);
  const [verification, setVerification] = useState<DevVerificationReport | null>(null);
  const [search, setSearch] = useState('');
  const [approvalFilter, setApprovalFilter] = useState('all');
  const [contentTypeFilter, setContentTypeFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('sa');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [concurrency, setConcurrency] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [confirmRegenAsset, setConfirmRegenAsset] = useState<AiAudioAssetRow | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [diagMetrics, setDiagMetrics] = useState<AudioPlaybackMetric[]>(() => getAudioPlaybackMetrics());
  const [diagSummary, setDiagSummary] = useState<AudioDiagSummary>(() => getAudioDiagSummary());
  const [benchResults, setBenchResults] = useState<BenchmarkScenarioResult[] | null>(null);
  const [showDiagTable, setShowDiagTable] = useState(true);
  const [qualityReport, setQualityReport] = useState<PronunciationQualityReportPayload | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const refresh = () => {
      setDiagMetrics(getAudioPlaybackMetrics());
      setDiagSummary(getAudioDiagSummary());
    };
    refresh();
    return subscribeAudioPlaybackMetrics(refresh);
  }, []);

  const loadQualityReport = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/audio/pronunciation-quality', { headers: authHeaders() });
      if (!res.ok) return;
      const data = (await res.json()) as { report?: PronunciationQualityReportPayload | null };
      if (data.report) setQualityReport(data.report);
    } catch {
      // Optional report fetch
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadQualityReport();
  }, [loadQualityReport]);

  const handleRunQualityEvaluation = async () => {
    setBusyAction('quality-eval');
    setMsg(null);
    try {
      const res = await fetch('/api/admin/audio/pronunciation-quality/evaluate', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Pronunciation quality evaluation failed.');
      }
      setQualityReport(data.report);
      setMsg({
        kind: 'ok',
        text: `Evaluated ${data.report.totalTested} stored VEXYL Sanskrit recordings · Passed: ${data.report.passedCount} (${data.report.passRatePercent}%) · Needs review: ${data.report.needsReviewCount} · Avg score: ${data.report.averageScore}%.`,
      });
    } catch (err) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Pronunciation quality evaluation failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateFlaggedQuality = async (assetIds?: string[]) => {
    setBusyAction('quality-regen');
    setMsg(null);
    try {
      const res = await fetch('/api/admin/audio/pronunciation-quality/regenerate-flagged', {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetIds,
          includeApproved: false,
          maxToRegenerate: 15,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Selective regeneration failed.');
      }
      if (data.report) setQualityReport(data.report);
      clearClientTtsCache();
      await loadLibrary();
      setMsg({
        kind: data.failed > 0 ? 'err' : 'ok',
        text: `Selective VEXYL regeneration finished: ${data.succeeded}/${data.attempted} regenerated (${data.skippedApproved} approved recordings preserved).`,
      });
    } catch (err) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Selective regeneration failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunLatencyBenchmark = async () => {
    setBusyAction('benchmark');
    setMsg(null);
    try {
      const results = await runDeveloperPlaybackBenchmark();
      setBenchResults(results);
      setDiagMetrics(getAudioPlaybackMetrics());
      setDiagSummary(getAudioDiagSummary());
      setMsg({
        kind: 'ok',
        text: `Latency benchmark finished (${results.length} scenarios, 0 VEXYL calls).`,
      });
    } catch (err) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Latency benchmark failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (approvalFilter !== 'all') qs.set('approval', approvalFilter);
      if (contentTypeFilter !== 'all') qs.set('contentType', contentTypeFilter);
      if (sectionFilter !== 'all') qs.set('section', sectionFilter);
      if (languageFilter !== 'all') qs.set('language', languageFilter);
      if (search.trim()) qs.set('search', search.trim());
      const [assetsRes, ovRes] = await Promise.all([
        fetch(`/api/admin/audio/assets?${qs.toString()}`, { headers: authHeaders() }),
        fetch('/api/admin/audio/overview', { headers: authHeaders() }),
      ]);
      if (!assetsRes.ok) throw new Error('Failed to load AI audio library.');
      const data = await assetsRes.json();
      setAssets(Array.isArray(data.assets) ? data.assets : []);
      if (ovRes.ok) {
        const ovData = (await ovRes.json()) as DevAudioOverviewPayload;
        setOverview(ovData);
        if (Array.isArray(ovData.sections)) setSections(ovData.sections);
        if (ovData.bulkQueue) setBulkQueue(ovData.bulkQueue);
      }
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Load failed.' });
    } finally {
      setLoading(false);
    }
  }, [authHeaders, approvalFilter, contentTypeFilter, sectionFilter, languageFilter, search]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    if (!bulkQueue || (!bulkQueue.workerActive && bulkQueue.status !== 'running')) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/admin/audio/sections', { headers: authHeaders() });
        if (!res.ok) return;
        const data = (await res.json()) as {
          bulkQueue?: DevBulkQueueStatus;
          sections?: SectionAudioSummaryRow[];
        };
        if (Array.isArray(data.sections)) setSections(data.sections);
        if (data.bulkQueue) {
          setBulkQueue(data.bulkQueue);
          if (!data.bulkQueue.workerActive && data.bulkQueue.status !== 'running') {
            clearClientTtsCache();
            void loadLibrary();
            void refreshAudioNotifications();
          }
        }
      } catch {
        // Ignore transient poll error
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [bulkQueue?.workerActive, bulkQueue?.status, authHeaders, loadLibrary, refreshAudioNotifications]);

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
      await loadLibrary();
      setMsg({ kind: 'ok', text: `Asset ${action === 'approve' ? 'approved' : 'marked rejected'}.` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const handleGenerateOne = async (
    asset: AiAudioAssetRow,
    confirmOverwriteApproved = false,
  ) => {
    if (!confirmOverwriteApproved && asset.approvalStatus === 'approved' && asset.fileLocation) {
      setConfirmRegenAsset(asset);
      return;
    }
    setConfirmRegenAsset(null);
    setBusyAction(`gen:${asset.id}`);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/audio/assets/${asset.id}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ voice: 'Aryan (VEXYL)', confirmOverwriteApproved }),
      });
      const data = await res.json();
      if (res.status === 409 && data.code === 'CONFIRM_OVERWRITE_APPROVED') {
        setConfirmRegenAsset(asset);
        return;
      }
      if (!res.ok || !data.ok) throw new Error(data.error || 'Generation failed.');
      clearClientTtsCache();
      await loadLibrary();
      setMsg({
        kind: 'ok',
        text: `Generated and permanently stored "${asset.sourceText}" using VEXYL Aryan (sa-IN).`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Generation failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncInventory = async () => {
    setBusyAction('sync');
    setMsg(null);
    try {
      const res = await fetch('/api/admin/audio/inventory-sync', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Inventory sync failed.');
      await loadLibrary();
      setMsg({
        kind: 'ok',
        text: `Synced ${data.summary?.totalInventoryItems ?? 0} total items (${data.summary?.newlyAdded ?? 0} newly extracted, ${data.summary?.alreadyStored ?? 0} stored on disk).`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Sync failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSectionAction = async (
    action: 'generate-one' | 'generate-all' | 'pause' | 'resume' | 'retry-failed',
    sectionName?: string,
  ) => {
    setBusyAction(`sec:${action}:${sectionName ?? 'all'}`);
    setMsg(null);
    try {
      let url = '/api/admin/audio/sections/generate';
      let body: Record<string, unknown> = { concurrency };
      if (action === 'generate-all') {
        body = { allSections: true, concurrency };
      } else if (action === 'generate-one' && sectionName) {
        body = { sectionName, concurrency };
      } else if (action === 'pause') {
        url = '/api/admin/audio/sections/pause';
        body = sectionName ? { sectionName } : {};
      } else if (action === 'resume') {
        url = '/api/admin/audio/sections/resume';
        body = sectionName ? { sectionName } : {};
      } else if (action === 'retry-failed') {
        url = '/api/admin/audio/sections/retry-failed';
        body = sectionName ? { sectionName } : {};
      }
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Section action failed.');
      if (Array.isArray(data.sections)) setSections(data.sections);
      if (data.bulkQueue) setBulkQueue(data.bulkQueue);
      void refreshAudioNotifications();
      setMsg({
        kind: 'ok',
        text:
          action === 'pause'
            ? `Paused${sectionName ? ` "${sectionName}"` : ' queue'} — checkpoint saved to disk.`
            : action === 'generate-all'
              ? `Started sequential section-by-section generation (${data.sectionOrder?.length ?? 0} sections).`
              : `Started background VEXYL generation for "${sectionName}" (${data.queuedCount ?? data.bulkQueue?.totalQueued ?? 0} items).`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Section action failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleChangeItemEmotion = async (assetId: string, emotion: string, regenerateNow = false) => {
    setBusyAction(`emo:${assetId}`);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/audio/assets/${encodeURIComponent(assetId)}/emotion`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ emotion, regenerateNow }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not update emotion profile.');
      if (data.bulkQueue) setBulkQueue(data.bulkQueue);
      await loadLibrary();
      setMsg({
        kind: 'ok',
        text: regenerateNow
          ? `Updated emotion to "${emotion}" and queued ONLY this item for background regeneration.`
          : `Emotion set to "${emotion}" (previous approved audio preserved until regenerated).`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Emotion update failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateSelected = async () => {
    if (selectedIds.length === 0) return;
    setBusyAction('regen-selected');
    setMsg(null);
    try {
      const res = await fetch('/api/admin/audio/regenerate-selected', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ assetIds: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not regenerate selected items.');
      if (data.bulkQueue) setBulkQueue(data.bulkQueue);
      if (Array.isArray(data.sections)) setSections(data.sections);
      setSelectedIds([]);
      setMsg({
        kind: 'ok',
        text: `Queued ${data.queuedCount} selected recording${data.queuedCount === 1 ? '' : 's'} for background VEXYL regeneration (existing WAVs preserved until ready).`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Regeneration failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleBulkAction = async (
    action: 'start-sample' | 'start-all' | 'pause' | 'resume' | 'retry-failed',
  ) => {
    setBusyAction(`bulk:${action}`);
    setMsg(null);
    try {
      let url = '/api/admin/audio/bulk/start';
      let body: Record<string, unknown> | undefined;
      if (action === 'start-sample') {
        body = { scope: 'sample', batchLimit: 8, concurrency, onlySanskrit: true };
      } else if (action === 'start-all') {
        body = { scope: 'missing-sanskrit', concurrency, onlySanskrit: true };
      } else if (action === 'pause') {
        url = '/api/admin/audio/bulk/pause';
      } else if (action === 'resume') {
        url = '/api/admin/audio/bulk/resume';
      } else if (action === 'retry-failed') {
        url = '/api/admin/audio/bulk/retry-failed';
      }
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Bulk queue action failed.');
      if (data.bulkQueue) setBulkQueue(data.bulkQueue);
      setMsg({
        kind: 'ok',
        text:
          action === 'pause'
            ? 'Bulk queue paused — progress saved to disk and ready to resume anytime.'
            : `Bulk queue active (${data.bulkQueue?.totalQueued ?? 0} queued items, VEXYL Aryan sa-IN).`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Bulk action failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyLibrary = async () => {
    setBusyAction('verify');
    setMsg(null);
    try {
      const res = await fetch('/api/admin/audio/verify', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Verification failed.');
      setVerification(data.verification);
      if (data.overview) setOverview(data.overview);
      setMsg({
        kind: 'ok',
        text: `Verified ${data.verification.validStoredFiles} valid audio files (${data.verification.validSanskritStoredFiles} Sanskrit · ${formatAudioBytes(data.verification.totalStorageBytes)}, ${formatAudioDuration(data.verification.totalDurationSec)} total). Missing: ${data.verification.missingFiles}, Corrupt: ${data.verification.corruptFiles?.length ?? 0}.`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Verification failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadZip = async () => {
    setBusyAction('zip');
    setMsg(null);
    try {
      const res = await fetch('/api/admin/audio/export-zip?rebuild=1', { headers: authHeaders() });
      if (!res.ok) throw new Error('Could not build or download audio library ZIP archive.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shabdafun-audio-library.zip';
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      await loadLibrary();
      setMsg({
        kind: 'ok',
        text: `Downloaded shabdafun-audio-library.zip (${formatAudioBytes(blob.size)}) with organized WAV folders and audio-manifest.json.`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'ZIP download failed.' });
    } finally {
      setBusyAction(null);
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

  const saSummary = overview?.sanskritSummary;
  const isQueueRunning = Boolean(bulkQueue?.workerActive || bulkQueue?.status === 'running');
  const queuePercent = bulkQueue ? bulkQueue.progressPercent : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileAudio className="w-5 h-5 text-[#007AFF]" />
            ShabdaFun Bulk Sanskrit Audio Library (VEXYL Aryan · sa-IN)
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Pre-generated permanent WAV library under <code className="font-mono">public/shabdafun-audio/</code> · Manifest-first instant playback with zero wait
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSyncInventory()}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 dark:bg-indigo-950/50 dark:border-indigo-800 dark:text-indigo-200 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Layers className={`w-3.5 h-3.5 ${busyAction === 'sync' ? 'animate-spin' : ''}`} />
            Sync Inventory
          </button>
          <button
            type="button"
            onClick={() => void handleVerifyLibrary()}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {busyAction === 'verify' ? 'Verifying…' : 'Verify Library'}
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadZip()}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Archive className="w-3.5 h-3.5" />
            {busyAction === 'zip' ? 'Building ZIP…' : 'Download All Audio (ZIP)'}
          </button>
          <button
            type="button"
            onClick={() => void handleExportMissing()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Missing CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNotifications((v) => !v);
              void refreshAudioNotifications();
            }}
            className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            Notifications
            {unreadAudioNotifications > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
                {unreadAudioNotifications}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => void loadLibrary()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Developer-Only Background Notification Centre */}
      {showNotifications && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-amber-600" />
                Developer Background Audio Notifications
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                Visible strictly to the authorized developer ·{' '}
                {browserNotificationPermission === 'granted'
                  ? 'Browser tab alerts enabled.'
                  : browserNotificationPermission === 'denied'
                    ? 'Browser notifications blocked in browser settings.'
                    : 'Enable browser alerts to get notified while working in other tabs.'}{' '}
                {!webPushConfigured &&
                  'Closed-browser Web Push requires VAPID keys & an always-on host.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {browserNotificationPermission !== 'granted' &&
                browserNotificationPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={() => void requestBrowserNotificationPermission()}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Enable Browser Alerts
                  </button>
                )}
              {unreadAudioNotifications > 0 && (
                <button
                  type="button"
                  onClick={() => void markAudioNotificationsRead()}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
                >
                  Mark All Read
                </button>
              )}
              {audioNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => void clearAudioNotifications()}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-600 dark:text-zinc-300 cursor-pointer"
                >
                  Clear Log
                </button>
              )}
            </div>
          </div>

          {audioNotifications.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">
              No background generation alerts yet. Start a section or edit Sanskrit content to receive live updates.
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-amber-200/60 dark:divide-white/10 rounded-lg border border-amber-200/70 dark:border-white/10 bg-white dark:bg-[#1C1C1E]">
              {audioNotifications.slice(0, 25).map((n) => (
                <div
                  key={n.id}
                  className={`px-3 py-2 text-xs flex items-start justify-between gap-3 ${
                    !n.read ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                          n.status === 'success'
                            ? 'bg-emerald-100 text-emerald-800'
                            : n.status === 'error'
                              ? 'bg-rose-100 text-rose-800'
                              : n.status === 'warning'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-indigo-100 text-indigo-800'
                        }`}
                      >
                        {n.status}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">{n.title}</span>
                      {n.sectionName && (
                        <span className="text-[10px] font-semibold text-slate-500">
                          · {n.sectionName}
                        </span>
                      )}
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        · {n.completionPct}%
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-zinc-300 mt-0.5">
                      {n.message}
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-400 whitespace-nowrap shrink-0">
                    {new Date(n.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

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

      {/* Extracted Sanskrit Library & VEXYL Migration Summary Cards */}
      {saSummary && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-bold text-emerald-900 dark:text-emerald-200">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Sole Provider: VEXYL TTS (Aryan · sa-IN)</span>
              <span className="text-emerald-700/70 dark:text-emerald-300/70">·</span>
              <span>Google TTS: Disabled ({overview?.migrationSummary?.googleRecordingsRemaining ?? 0} active)</span>
            </div>
            <div className="font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
              Overall Completion: {(saSummary.overallCompletionPercent ?? 0).toFixed(2)}%
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, saSummary.overallCompletionPercent ?? 0))}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C1E] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">Total Required</div>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {saSummary.totalSanskrit}
              </div>
              <div className="text-[10px] text-slate-400">Sanskrit deduplicated</div>
            </div>
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3">
              <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Vexyl Completed</div>
              <div className="text-xl font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums mt-0.5">
                {saSummary.totalSanskritVexyl ?? saSummary.totalSanskritStored}
              </div>
              <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                {saSummary.totalSanskritStored} total stored
              </div>
            </div>
            <div className="rounded-xl border border-sky-200 dark:border-sky-800/60 bg-sky-50/40 dark:bg-sky-950/20 p-3">
              <div className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300">Generating Now</div>
              <div className="text-xl font-extrabold text-sky-800 dark:text-sky-200 tabular-nums mt-0.5">
                {saSummary.totalSanskritGenerating ?? bulkQueue?.currentAssetIds.length ?? 0}
              </div>
              <div className="text-[10px] text-sky-600 dark:text-sky-400">Active VEXYL workers</div>
            </div>
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 p-3">
              <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">Pending</div>
              <div className="text-xl font-extrabold text-amber-800 dark:text-amber-200 tabular-nums mt-0.5">
                {saSummary.totalSanskritPending}
              </div>
              <div className="text-[10px] text-amber-600 dark:text-amber-400">Awaiting bulk queue</div>
            </div>
            <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/40 dark:bg-rose-950/20 p-3">
              <div className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">Failed</div>
              <div className="text-xl font-extrabold text-rose-800 dark:text-rose-200 tabular-nums mt-0.5">
                {saSummary.totalSanskritFailed}
              </div>
              <div className="text-[10px] text-rose-600 dark:text-rose-400">Retry safely anytime</div>
            </div>
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-3">
              <div className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">Replaced Google</div>
              <div className="text-xl font-extrabold text-indigo-800 dark:text-indigo-200 tabular-nums mt-0.5">
                {overview?.migrationSummary?.replacedGoogleRecordings ?? saSummary.replacedGoogleRecordings ?? 0}
              </div>
              <div className="text-[10px] text-indigo-600 dark:text-indigo-400">
                {overview?.migrationSummary?.removedGoogleFiles ?? 0} old files archived
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C1E] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">Storage</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatAudioBytes(overview?.storageSummary?.totalStorageBytes)}
              </div>
              <div className="text-[10px] text-slate-400">
                {formatAudioDuration(overview?.storageSummary?.totalDurationSec)} on disk
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(['word', 'sentence', 'question', 'answer', 'instruction', 'feedback', 'other'] as const).map(
              (ct) => {
                const counts = saSummary.byContentType[ct];
                if (!counts || counts.total === 0) return null;
                return (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => setContentTypeFilter(contentTypeFilter === ct ? 'all' : ct)}
                    className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer transition-colors ${
                      contentTypeFilter === ct
                        ? 'bg-[#007AFF] text-white border-[#007AFF]'
                        : 'bg-slate-50 dark:bg-[#2C2C2E] border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    {ct}: {counts.stored}/{counts.total}
                  </button>
                );
              },
            )}
          </div>
        </div>
      )}

      {/* Resumable Bulk Generation Queue Panel */}
      <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Resumable Bulk Audio Generation Queue (VEXYL Aryan · sa-IN)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400">
              Persists progress to disk · Safe retry &amp; pause/resume · Never overwrites existing approved recordings
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={concurrency}
              disabled={isQueueRunning}
              onChange={(e) => setConcurrency(Number(e.target.value) === 2 ? 2 : 1)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
              title="Safe concurrency limit"
            >
              <option value={1}>Concurrency: 1 (Safe)</option>
              <option value={2}>Concurrency: 2 (Fast)</option>
            </select>
            {isQueueRunning ? (
              <button
                type="button"
                onClick={() => void handleBulkAction('pause')}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Pause Queue
              </button>
            ) : (
              <>
                {bulkQueue && bulkQueue.status === 'paused' && bulkQueue.remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleBulkAction('resume')}
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Resume ({bulkQueue.remainingCount} left)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleBulkAction('start-sample')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#2C2C2E] border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-200 text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate Sample (8)
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkAction('start-all')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate All Missing Sanskrit
                </button>
                {((bulkQueue?.failedCount ?? 0) > 0 || (saSummary?.totalSanskritFailed ?? 0) > 0) && (
                  <button
                    type="button"
                    onClick={() => void handleBulkAction('retry-failed')}
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retry Failed
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {bulkQueue && bulkQueue.totalQueued > 0 && (
          <div className="space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800 dark:text-zinc-200">
                Status: <span className="uppercase">{bulkQueue.status}</span> · {bulkQueue.cursorIndex}/{bulkQueue.totalQueued} ({queuePercent}%)
              </span>
              <span className="text-slate-600 dark:text-zinc-300 tabular-nums">
                <strong className="text-emerald-700 dark:text-emerald-300">{bulkQueue.completedCount}</strong> saved ·{' '}
                <strong className="text-rose-700 dark:text-rose-300">{bulkQueue.failedCount}</strong> failed ·{' '}
                <strong>{bulkQueue.skippedCount}</strong> skipped
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-indigo-200/70 dark:bg-indigo-900/50 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${queuePercent}%` }}
              />
            </div>
            {bulkQueue.currentSourceTexts.length > 0 && isQueueRunning && (
              <div className="text-[11px] text-slate-600 dark:text-zinc-300">
                Generating now:{' '}
                <span className="font-devanagari font-bold text-slate-900 dark:text-white">
                  {bulkQueue.currentSourceTexts.join(' · ')}
                </span>
              </div>
            )}
            {bulkQueue.failedItems.length > 0 && (
              <div className="text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5">
                {bulkQueue.failedItems.slice(-3).map((e, i) => (
                  <div key={`${e.assetId}-${i}`}>
                    <span className="font-devanagari font-bold">{e.sourceText}</span>: {e.message}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sanskrit Pronunciation Quality Evaluation Report (7-Criteria Rubric) */}
      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Sanskrit Pronunciation Quality Report (VEXYL Aryan · Target ≥ 70%)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Evaluates stored Sanskrit recordings on Devanagari integrity, vowel length, articulation, conjuncts, visarga/anusvāra, syllable clarity &amp; speech rhythm.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRunQualityEvaluation()}
              disabled={busyAction !== null}
              className="arcade-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className={`w-3.5 h-3.5 ${busyAction === 'quality-eval' ? 'animate-pulse' : ''}`} />
              {busyAction === 'quality-eval' ? 'Evaluating…' : 'Run Quality Check'}
            </button>
            {qualityReport && qualityReport.needsReviewCount > 0 && (
              <button
                type="button"
                onClick={() => void handleRegenerateFlaggedQuality()}
                disabled={busyAction !== null}
                className="arcade-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'quality-regen' ? 'animate-spin' : ''}`} />
                {busyAction === 'quality-regen'
                  ? 'Regenerating Flagged…'
                  : `Regenerate Flagged Only (${qualityReport.needsReviewCount})`}
              </button>
            )}
          </div>
        </div>

        {qualityReport ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs tabular-nums">
              <div className="glass-inset rounded-xl p-2.5">
                <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Tested</div>
                <div className="text-lg font-extrabold text-slate-900 dark:text-white">{qualityReport.totalTested}</div>
              </div>
              <div className="glass-inset rounded-xl p-2.5">
                <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase">Passed (≥70%)</div>
                <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                  {qualityReport.passedCount} ({qualityReport.passRatePercent}%)
                </div>
              </div>
              <div className="glass-inset rounded-xl p-2.5">
                <div className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase">Needs Review</div>
                <div className="text-lg font-extrabold text-amber-700 dark:text-amber-300">
                  {qualityReport.needsReviewCount}
                </div>
              </div>
              <div className="glass-inset rounded-xl p-2.5">
                <div className="text-[10px] font-bold text-sky-700 dark:text-sky-400 uppercase">Avg Score</div>
                <div className="text-lg font-extrabold text-sky-700 dark:text-sky-300">
                  {qualityReport.averageScore}%
                </div>
              </div>
              <div className="glass-inset rounded-xl p-2.5 col-span-2 sm:col-span-1">
                <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">Mode</div>
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200 mt-1 truncate">
                  {qualityReport.evaluationMode === 'hybrid-dsp-multimodal' ? 'DSP + Multimodal' : 'Acoustic Śikṣā DSP'}
                </div>
              </div>
            </div>

            {qualityReport.flaggedItems.length > 0 ? (
              <div className="rounded-xl border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/55 dark:bg-amber-950/20 p-3 space-y-2">
                <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  Flagged Recordings Needing Review (Approved recordings are never overwritten automatically):
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-amber-200/60 dark:divide-amber-500/20">
                  {qualityReport.flaggedItems.slice(0, 20).map((row) => (
                    <div key={row.assetId} className="py-2 flex flex-wrap items-start justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-devanagari text-sm font-extrabold text-slate-900 dark:text-white">
                            {row.sourceText}
                          </span>
                          <span className="font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                            {row.overallScore}%
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            {row.section} · {row.approvalStatus}
                          </span>
                        </div>
                        {row.issuesDetected.length > 0 && (
                          <div className="text-[11px] text-rose-700 dark:text-rose-300">
                            Issues: {row.issuesDetected.join(' ')}
                          </div>
                        )}
                        {row.suggestedCorrections.length > 0 && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            Suggestion: {row.suggestedCorrections[0]}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={busyAction !== null || row.approvalStatus === 'approved'}
                        onClick={() => void handleRegenerateFlaggedQuality([row.assetId])}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer shrink-0"
                        title={
                          row.approvalStatus === 'approved'
                            ? 'Approved recordings are protected from automatic overwrite'
                            : 'Regenerate only this flagged recording using VEXYL Aryan'
                        }
                      >
                        {row.approvalStatus === 'approved' ? 'Approved (Protected)' : 'Regenerate'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                All {qualityReport.totalTested} evaluated VEXYL recordings met or exceeded the {qualityReport.passThreshold}% pronunciation quality threshold.
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Click <strong>Run Quality Check</strong> to evaluate all stored VEXYL Sanskrit recordings and inspect any flagged items.
          </p>
        )}
      </div>

      {/* Section-Wise Audio Generation Control Panel */}
      {sections.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-[#007AFF]" />
                Section-Wise Sanskrit Audio Generation ({sections.length} Discovered Sections)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Generate one section at a time or sequentially across all sections · Auto-persists after every recording · Auto-resumes after backend restart
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isQueueRunning ? (
                <button
                  type="button"
                  onClick={() => void handleSectionAction('pause', bulkQueue?.activeSection ?? undefined)}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  Pause Active Section
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSectionAction('generate-all')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate All Sections Sequentially
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#2C2C2E] text-slate-500 text-[10px] uppercase font-bold">
                <tr>
                  <th className="px-3 py-2">Section</th>
                  <th className="px-3 py-2">Progress</th>
                  <th className="px-3 py-2">Valid / Pend / Gen / Fail</th>
                  <th className="px-3 py-2">Emotions</th>
                  <th className="px-3 py-2">Queue</th>
                  <th className="px-3 py-2 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                {sections.map((sec) => {
                  const isThisActive = isQueueRunning && bulkQueue?.activeSection === sec.sectionName;
                  const isThisPaused =
                    !isQueueRunning &&
                    bulkQueue?.status === 'paused' &&
                    bulkQueue?.activeSection === sec.sectionName;
                  return (
                    <tr key={sec.sectionName} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">
                        {sec.sectionName}
                      </td>
                      <td className="px-3 py-2 min-w-[130px]">
                        <div className="flex items-center justify-between text-[10px] font-bold mb-0.5 tabular-nums">
                          <span>
                            {sec.completed}/{sec.total}
                          </span>
                          <span className="text-emerald-700 dark:text-emerald-300">
                            {sec.completionPct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 transition-all"
                            style={{ width: `${Math.min(100, sec.completionPct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2 tabular-nums text-[11px]">
                        <span className="text-emerald-700 dark:text-emerald-300 font-bold">{sec.existingValid}</span>{' '}
                        /{' '}
                        <span className="text-amber-700 dark:text-amber-300 font-bold">{sec.pending}</span>{' '}
                        /{' '}
                        <span className="text-sky-700 dark:text-sky-300 font-bold">{sec.generating}</span>{' '}
                        /{' '}
                        <span className="text-rose-700 dark:text-rose-300 font-bold">{sec.failed}</span>
                      </td>
                      <td className="px-3 py-2 text-[10px] text-slate-600 dark:text-zinc-300 max-w-[140px] truncate">
                        {sec.assignedEmotions.join(', ')}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${
                            sec.queueStatus === 'completed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : sec.queueStatus === 'running'
                                ? 'bg-indigo-100 text-indigo-800'
                                : sec.queueStatus === 'paused'
                                  ? 'bg-amber-100 text-amber-800'
                                  : sec.queueStatus === 'failed'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {sec.queueStatus}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {isThisActive ? (
                            <button
                              type="button"
                              onClick={() => void handleSectionAction('pause', sec.sectionName)}
                              className="px-2 py-1 rounded bg-amber-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Pause
                            </button>
                          ) : isThisPaused ? (
                            <button
                              type="button"
                              onClick={() => void handleSectionAction('resume', sec.sectionName)}
                              className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Resume
                            </button>
                          ) : sec.pending > 0 || sec.completed < sec.total ? (
                            <button
                              type="button"
                              disabled={isQueueRunning || busyAction !== null}
                              onClick={() => void handleSectionAction('generate-one', sec.sectionName)}
                              className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Generate
                            </button>
                          ) : null}
                          {sec.failed > 0 && !isQueueRunning && (
                            <button
                              type="button"
                              onClick={() => void handleSectionAction('retry-failed', sec.sectionName)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Retry Failed
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSectionFilter(sec.sectionName)}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-white/15 text-[10px] font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            Listen
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {verification && (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#2C2C2E] p-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-slate-800 dark:text-white">
            Integrity Check: {verification.validStoredFiles} valid audio ({verification.validSanskritStoredFiles} Sanskrit) ·{' '}
            {verification.missingFiles} missing · {verification.corruptFiles.length} corrupt ·{' '}
            {formatAudioBytes(verification.totalStorageBytes)} ({formatAudioDuration(verification.totalDurationSec)})
          </div>
          <span className="text-[10px] text-slate-500">Checked {new Date(verification.verifiedAt).toLocaleTimeString()}</span>
        </div>
      )}

      {/* Developer-Only Playback Latency Diagnostics (Never visible to learners) */}
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-black text-slate-900 dark:text-white">
              Playback Performance Diagnostics (Developer Only)
            </div>
            <div className="text-[11px] text-slate-600 dark:text-zinc-400">
              Measures real click-to-audio-start stages: manifest lookup, server TTFB, download, decode, cache hit/miss, and VEXYL call guard.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRunLatencyBenchmark}
              disabled={busyAction !== null}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {busyAction === 'benchmark' ? 'Measuring…' : 'Run Latency Benchmark'}
            </button>
            <button
              type="button"
              onClick={() => setShowDiagTable((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
            >
              {showDiagTable ? 'Hide Log' : `Show Log (${diagMetrics.length})`}
            </button>
            {diagMetrics.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearAudioPlaybackMetrics();
                  setBenchResults(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-600 dark:text-zinc-300 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <div className="rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-200 dark:border-white/10 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Avg Start</div>
            <div className="text-base font-black text-emerald-700 dark:text-emerald-300">
              {diagSummary.playedCount > 0 ? `${diagSummary.avgClickToStartMs} ms` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-200 dark:border-white/10 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">P50 / P95 Start</div>
            <div className="text-base font-black text-slate-900 dark:text-white">
              {diagSummary.playedCount > 0
                ? `${diagSummary.p50ClickToStartMs} / ${diagSummary.p95ClickToStartMs} ms`
                : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-200 dark:border-white/10 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Cache Hit Rate</div>
            <div className="text-base font-black text-indigo-700 dark:text-indigo-300">
              {diagSummary.playedCount > 0 ? `${diagSummary.cacheHitRatePct}%` : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-200 dark:border-white/10 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">VEXYL Calls on Play</div>
            <div
              className={`text-base font-black ${
                diagSummary.vexylCallsCount === 0
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-rose-600'
              }`}
            >
              {diagSummary.vexylCallsCount}
            </div>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-200 dark:border-white/10 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">Recorded Plays</div>
            <div className="text-base font-black text-slate-900 dark:text-white">
              {diagSummary.playedCount}
              {diagSummary.missingCount > 0 ? ` (${diagSummary.missingCount} pending)` : ''}
            </div>
          </div>
        </div>

        {benchResults && benchResults.length > 0 && (
          <div className="rounded-xl bg-white dark:bg-[#1C1C1E] border border-emerald-200 dark:border-emerald-500/25 p-3">
            <div className="text-[11px] font-black text-emerald-800 dark:text-emerald-300 mb-2">
              Latest Live Browser Benchmark Results
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
              {benchResults.map((r, i) => (
                <div
                  key={`${r.scenario}-${i}`}
                  className="rounded-lg border border-slate-200 dark:border-white/10 p-2 bg-slate-50/70 dark:bg-[#2C2C2E]"
                >
                  <div className="font-extrabold text-slate-800 dark:text-white">{r.scenario}</div>
                  <div className="font-devanagari text-slate-600 dark:text-zinc-300 truncate">{r.text}</div>
                  <div className="mt-1 font-black text-emerald-700 dark:text-emerald-300">
                    Total: {r.totalClickToStartMs} ms ({r.cacheTier})
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                    TTFB {r.serverResponseMs}ms · DL {r.downloadMs}ms · Dec {r.decodeMs}ms ·{' '}
                    {formatAudioBytes(r.fileSizeBytes)} · Vexyl: {r.vexylCalled ? 'YES' : 'No'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {showDiagTable && diagMetrics.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C1E]">
            <table className="w-full text-[11px] text-left">
              <thead className="bg-slate-50 dark:bg-[#2C2C2E] text-slate-600 dark:text-zinc-300 font-bold uppercase text-[10px]">
                <tr>
                  <th className="px-2.5 py-2">Text</th>
                  <th className="px-2.5 py-2">Cache</th>
                  <th className="px-2.5 py-2">Lookup</th>
                  <th className="px-2.5 py-2">Server</th>
                  <th className="px-2.5 py-2">Download</th>
                  <th className="px-2.5 py-2">Decode</th>
                  <th className="px-2.5 py-2">Total Start</th>
                  <th className="px-2.5 py-2">Size</th>
                  <th className="px-2.5 py-2">Vexyl</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                {diagMetrics.slice(0, 15).map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                    <td className="px-2.5 py-1.5 font-devanagari font-bold text-slate-900 dark:text-white max-w-[160px] truncate">
                      {m.text}
                    </td>
                    <td className="px-2.5 py-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                          m.cacheHit
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : m.status === 'missing'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'
                        }`}
                      >
                        {m.cacheTier}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 tabular-nums">{(m.manifestLookupMs + m.urlRetrievalMs).toFixed(2)}ms</td>
                    <td className="px-2.5 py-1.5 tabular-nums">{m.serverResponseMs}ms</td>
                    <td className="px-2.5 py-1.5 tabular-nums">{m.downloadMs}ms</td>
                    <td className="px-2.5 py-1.5 tabular-nums">{m.decodeMs}ms</td>
                    <td className="px-2.5 py-1.5 font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                      {m.totalClickToAudioMs}ms
                    </td>
                    <td className="px-2.5 py-1.5 tabular-nums">
                      {m.fileSizeBytes > 0 ? formatAudioBytes(m.fileSizeBytes) : '—'}
                    </td>
                    <td className="px-2.5 py-1.5 font-bold">
                      {m.vexylCalled ? (
                        <span className="text-rose-600">Yes</span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-300">No</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={languageFilter}
          onChange={(e) => setLanguageFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
        >
          <option value="sa">Sanskrit Only (sa)</option>
          <option value="all">All Languages</option>
          <option value="en">English Only (en)</option>
        </select>
        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold max-w-[200px]"
        >
          <option value="all">All Sections</option>
          {sections.map((s) => (
            <option key={s.sectionName} value={s.sectionName}>
              {s.sectionName} ({s.completed}/{s.total})
            </option>
          ))}
        </select>
        <select
          value={contentTypeFilter}
          onChange={(e) => setContentTypeFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
        >
          <option value="all">All Content Types</option>
          <option value="word">Words</option>
          <option value="sentence">Sentences</option>
          <option value="question">Questions</option>
          <option value="answer">Answers</option>
          <option value="instruction">Instructions</option>
          <option value="feedback">Frog Feedback</option>
          <option value="other">Other</option>
        </select>
        <select
          value={approvalFilter}
          onChange={(e) => setApprovalFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold"
        >
          <option value="all">All Approval States</option>
          <option value="approved">Approved</option>
          <option value="pending_review">Pending Review</option>
          <option value="unreviewed">Unreviewed / Missing</option>
          <option value="rejected">Rejected</option>
        </select>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Sanskrit word, question, sentence, or ID..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs"
          />
        </div>
        {selectedIds.length > 0 && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleRegenerateSelected()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Regenerate Selected ({selectedIds.length})
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden">
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#2C2C2E] text-slate-500 text-[11px] uppercase font-bold sticky top-0">
              <tr>
                <th className="px-2.5 py-2.5 w-8">
                  <input
                    type="checkbox"
                    aria-label="Select visible items"
                    checked={
                      assets.slice(0, 150).length > 0 &&
                      assets.slice(0, 150).every((a) => selectedIds.includes(a.id))
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(assets.slice(0, 150).map((a) => a.id));
                      } else {
                        setSelectedIds([]);
                      }
                    }}
                  />
                </th>
                <th className="px-3 py-2.5">Text / Type / Section</th>
                <th className="px-3 py-2.5">Emotion Profile</th>
                <th className="px-3 py-2.5">Voice &amp; File</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/10">
              {assets.slice(0, 150).map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                  <td className="px-2.5 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Select ${a.sourceText}`}
                      checked={selectedIds.includes(a.id)}
                      onChange={(e) => {
                        setSelectedIds((prev) =>
                          e.target.checked
                            ? Array.from(new Set([...prev, a.id]))
                            : prev.filter((id) => id !== a.id),
                        );
                      }}
                    />
                  </td>
                  <td className="px-3 py-2.5 max-w-xs">
                    <div className="font-devanagari font-bold text-slate-900 dark:text-white truncate">
                      {a.sourceText}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      P{a.priority} · {a.contentType || a.kind} · {a.section || a.category} · {a.languageCode}
                    </div>
                    {a.needsRegeneration && (
                      <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                        Update queued ({a.pendingReplacementReason || 'Pending replacement'})
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    {a.languageCode === 'sa' && a.kind !== 'sfx' ? (
                      <select
                        value={a.emotion || 'default'}
                        disabled={busyAction === `emo:${a.id}`}
                        onChange={(e) => void handleChangeItemEmotion(a.id, e.target.value, false)}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-[11px] font-semibold"
                        title="Assign emotion profile for VEXYL Aryan synthesis"
                      >
                        {EMOTION_PROFILE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-[10px] text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-zinc-300">
                    <div className="font-bold">{a.voiceName}</div>
                    <div className="text-[10px] text-slate-400">
                      {a.fileLocation
                        ? `${formatAudioBytes(a.fileSizeBytes)} · ${formatAudioDuration(a.durationSec)}`
                        : 'Not generated yet'}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="font-bold text-slate-700 dark:text-zinc-200">
                      {a.approvalStatus}
                    </span>
                    <span className="text-[10px] text-slate-400 block">{a.generationStatus}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {a.languageCode === 'sa' && a.kind !== 'sfx' && (
                        <button
                          type="button"
                          onClick={() => void handleGenerateOne(a)}
                          disabled={busyAction !== null}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-40 ${
                            a.fileLocation
                              ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 dark:bg-white/5 dark:border-white/15 dark:text-zinc-200'
                              : 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
                          }`}
                          title={a.fileLocation ? 'Regenerate with VEXYL Aryan' : 'Generate with VEXYL Aryan'}
                        >
                          <Sparkles className="w-3 h-3" />
                          {busyAction === `gen:${a.id}` ? '…' : a.fileLocation ? 'Regen' : 'Gen'}
                        </button>
                      )}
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
                            title="Download WAV"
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

      {confirmRegenAsset && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-amber-900 dark:text-amber-200 font-bold">
            Overwrite approved VEXYL recording for{' '}
            <span className="font-devanagari underline">{confirmRegenAsset.sourceText}</span>? The previous version will be archived safely.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleGenerateOne(confirmRegenAsset, true)}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
            >
              Confirm Regenerate
            </button>
            <button
              type="button"
              onClick={() => setConfirmRegenAsset(null)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/20 bg-white dark:bg-[#2C2C2E] font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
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
  const [currentAppVersion, setCurrentAppVersion] = useState<string>(
    () => getRunningAppVersion().version,
  );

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
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                ShabdaFun Developer Control Panel
              </span>
              <button
                type="button"
                onClick={() => setActiveModule('versions')}
                title="Open Version Control & Backups"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-500/40 cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors"
              >
                <GitBranch className="w-3 h-3" />v{currentAppVersion}
              </button>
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

          {activeModule === 'question-preview' && (
            <DeveloperQuestionPreview authHeaders={authHeaders} />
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

          {activeModule === 'versions' && (
            <VersionControlPanel
              authHeaders={authHeaders}
              onPublishedVersionChanged={setCurrentAppVersion}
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
