import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileAudio,
  Link2,
  Lock,
  LogOut,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  XCircle,
  BookOpenCheck,
  BarChart3,
  Trash2,
  RotateCcw,
  Volume2,
  Layers,
  Wand2,
} from 'lucide-react';
import {
  clearClientTtsCache,
  previewFrogFeedbackExpression,
  speakCompanionFeedback,
} from '../utils/sound';
import { MandukaFrog, type FrogPose } from './MandukaFrog';
import type { FrogFeedbackEmotion } from '../../shared/frogFeedbackEngine';
import { AdminAbhyasaManager } from './abhyasa/AdminAbhyasaManager';
import { AdminLearnerAnalyticsPanel } from './admin/AdminLearnerAnalyticsPanel';
import { AdminBulkAudioUploader } from './admin/AdminBulkAudioUploader';

type TtsKind =
  | 'sanskrit'
  | 'sutra'
  | 'shloka'
  | 'subhashita'
  | 'sentence'
  | 'companion-correct'
  | 'companion-wrong'
  | 'instruction'
  | 'sfx';

type SpeechLanguage = 'sa' | 'en' | 'kn' | 'hi';

interface AudioVersionSnapshot {
  version: number;
  fileLocation: string;
  publicUrl?: string | null;
  fileFormat: 'wav' | 'mp3' | 'ogg' | 'm4a' | null;
  fileSizeBytes: number;
  voiceName: string;
  providerName: string;
  providerId?: string;
  modelId?: string;
  approvalStatus: 'unreviewed' | 'pending_review' | 'approved' | 'rejected' | 'outdated';
  archivedAt: string;
  reason?: string;
}

interface BatchGenerationStatus {
  running: boolean;
  stopRequested: boolean;
  mode: 'sample' | 'missing' | 'failed' | 'feedback' | 'idle';
  startedAt: string | null;
  finishedAt: string | null;
  totalPlanned: number;
  completed: number;
  succeeded: number;
  failed: number;
  skipped: number;
  currentAssetId: string | null;
  currentText: string | null;
  lastError: string | null;
  recentErrors: Array<{ assetId: string; sourceText: string; error: string; at: string }>;
}

interface BulkQueueStatus {
  status: 'idle' | 'running' | 'paused' | 'completed';
  scope: 'all-sanskrit' | 'missing-sanskrit' | 'failed' | 'feedback' | 'sample';
  workerActive: boolean;
  concurrency: 1 | 2;
  onlySanskrit: boolean;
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

interface LibraryVerificationReport {
  verifiedAt: string;
  totalCatalogEntries: number;
  totalSanskritEntries: number;
  validStoredFiles: number;
  validSanskritStoredFiles: number;
  corruptFiles: Array<{ assetId: string; fileLocation: string; reason: string }>;
  missingFiles: number;
  failedItems: number;
  pendingItems: number;
  totalStorageBytes: number;
  totalDurationSec: number;
}

interface FeedbackExpressionOverview {
  id: string;
  assetId: string;
  outcome: 'correct' | 'wrong';
  text: string;
  iast: string;
  english: string;
  emotion: FrogFeedbackEmotion;
  stored: boolean;
  publicUrl: string | null;
  approvalStatus: string;
  voiceName: string;
}

interface AudioAssetRecord {
  id: string;
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  contentType?: string;
  priority: 1 | 2 | 3;
  category: string;
  section?: string;
  emotion?: string;
  linkedWordId?: string;
  linkedLesson?: string;
  voiceName: string;
  providerName: string;
  providerId?: string;
  modelId?: string;
  resolvedLocale?: string;
  storageFolder?: string;
  filename?: string | null;
  publicUrl?: string | null;
  assetVersionKey?: string;
  fileLocation: string | null;
  fileFormat: 'wav' | 'mp3' | 'ogg' | 'm4a' | null;
  fileSizeBytes: number;
  durationSec?: number | null;
  sampleRate?: number | null;
  generatedAt?: string | null;
  generationStatus:
    | 'missing'
    | 'pending'
    | 'queued'
    | 'generating'
    | 'generated'
    | 'uploaded'
    | 'pregenerated'
    | 'failed';
  approvalStatus: 'unreviewed' | 'pending_review' | 'approved' | 'rejected' | 'outdated';
  cacheKey: string;
  pronunciationProfile: string;
  createdAt: string;
  updatedAt: string;
  lastVerifiedAt: string | null;
  audioVersion: number;
  requestCount: number;
  lastError?: string | null;
  notes?: string | null;
  previousVersions?: AudioVersionSnapshot[];
  deletedBackup?: AudioVersionSnapshot | null;
  deletedAt?: string | null;
}

interface AudioBudgetSettings {
  monthlySpendingLimitInr: 0;
  activeProviderId: 'vexyl-tts' | 'manual-only';
  vexylVoiceStyle?: 'default' | 'warm' | 'formal';
  allowLearnerOnDemandFreeGeneration: boolean;
  conservativeDailyRequestCap: number;
  conservativeMonthlyRequestCap: number;
  conservativeMonthlyCharCap: number;
  requireAdminApprovalForGeneratedPlayback: boolean;
  updatedAt: string;
}

interface ProviderQuotaStatus {
  providerId: string;
  providerName: string;
  isStrictlyFreeTier: true;
  monthlySpendingLimitInr: 0;
  configured: boolean;
  sanskritSupported: boolean;
  sanskritLocaleVerified: boolean;
  verifiedLocale: string | null;
  quotaSource: 'provider-reported' | 'conservative-local-guardrail' | 'manual-no-api';
  remainingRequestsEstimate: number | null;
  dailyLimitGuardrail: number;
  dailyUsed: number;
  monthlyLimitGuardrail: number;
  monthlyUsed: number;
  monthlyCharsUsed: number;
  monthlyCharCap: number;
  cooldownActive: boolean;
  cooldownRemainingSec: number;
  canGenerateNow: boolean;
  statusMessage: string;
}

interface AdminOverview {
  approvedVoice?: {
    providerId: string;
    providerDisplayName: string;
    modelId: string;
    voiceId: string;
    sanskritLocale: string;
    storageRoot: string;
    publicUrlPrefix: string;
  };
  storageSummary?: {
    storageRoot: string;
    publicUrlPrefix: string;
    totalStoredOnDisk: number;
    totalStorageBytes?: number;
    totalDurationSec?: number;
    folderCounts: Record<string, { total: number; stored: number }>;
    audit?: {
      preservedPreGenerated: number;
      replacedGoogleRecordings?: number;
      removedGoogleFiles?: number;
      quarantinedZephyrFiles: number;
      reconciledMissingLinks: number;
    };
  };
  sanskritSummary?: {
    totalSanskrit: number;
    totalSanskritStored: number;
    totalSanskritPending: number;
    totalSanskritFailed: number;
    byContentType: Record<string, { total: number; stored: number; pending: number; failed: number }>;
  };
  bulkQueue?: BulkQueueStatus;
  zipExport?: {
    exists: boolean;
    fileCount: number;
    totalBytes: number;
    createdAt: string | null;
    downloadEndpoint: string;
  };
  counts: {
    total: number;
    approved: number;
    pendingReview: number;
    missing: number;
    pendingRequests: number;
    failed: number;
    deletedRecoverable?: number;
    activeQueueCount: number;
  };
  byPriority: {
    1: { total: number; approved: number };
    2: { total: number; approved: number };
    3: { total: number; approved: number };
  };
  sectionCounts?: Record<string, { total: number; stored: number; sanskrit: number }>;
  feedbackExpressions?: FeedbackExpressionOverview[];
  batchStatus?: BatchGenerationStatus;
  usage: {
    monthKey: string;
    totalRequests: number;
    totalCharacters: number;
    successfulGenerations: number;
    failedGenerations: number;
    cacheHits: number;
    estimatedSpendInr: 0;
  };
  settings: AudioBudgetSettings;
  providerQuota: ProviderQuotaStatus;
}

interface AdminAudioDashboardProps {
  onBackHome: () => void;
  initialTab?: 'audio' | 'abhyasa' | 'learners';
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio file.'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AdminAudioDashboard: React.FC<AdminAudioDashboardProps> = ({
  onBackHome,
  initialTab = 'audio',
}) => {
  const [adminTab, setAdminTab] = useState<'audio' | 'abhyasa' | 'learners'>(initialTab);
  useEffect(() => {
    setAdminTab(initialTab);
  }, [initialTab]);

  // Bearer token stays strictly in React memory (never persisted to localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<{
    configuredViaEnv: boolean;
    setupRequired: boolean;
  } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [assets, setAssets] = useState<AudioAssetRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Filters
  const [priorityFilter, setPriorityFilter] = useState<'all' | '1' | '2' | '3'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'sa' | 'en'>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(60);

  // Preview audio state
  const [playingAssetId, setPlayingAssetId] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  // Per-row busy state
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);

  // Inline overwrite confirmation for approved recordings
  const [overwriteConfirm, setOverwriteConfirm] = useState<
    | { type: 'generate'; asset: AudioAssetRecord }
    | { type: 'upload'; asset: AudioAssetRecord; file: File }
    | null
  >(null);

  // Batch generation, resumable bulk queue, verification & ZIP export state
  const [batchStatus, setBatchStatus] = useState<BatchGenerationStatus | null>(null);
  const [bulkQueue, setBulkQueue] = useState<BulkQueueStatus | null>(null);
  const [bulkConcurrency, setBulkConcurrency] = useState<1 | 2>(1);
  const [verifyingLibrary, setVerifyingLibrary] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [verificationReport, setVerificationReport] = useState<LibraryVerificationReport | null>(null);
  const [batchMode, setBatchMode] = useState<'sample' | 'feedback' | 'missing' | 'failed'>('sample');
  const [batchSize, setBatchSize] = useState<number>(5);
  const [batchPriority, setBatchPriority] = useState<'all' | '1' | '2' | '3'>('all');
  const [batchSection, setBatchSection] = useState<string>('all');
  const [batchOnlySanskrit, setBatchOnlySanskrit] = useState<boolean>(true);
  const [syncingInventory, setSyncingInventory] = useState(false);

  // Frog feedback expression live previewer state
  const [previewFrogPose, setPreviewFrogPose] = useState<FrogPose>('idle');
  const [previewFrogEmotion, setPreviewFrogEmotion] = useState<FrogFeedbackEmotion | undefined>(undefined);
  const [previewFrogMouth, setPreviewFrogMouth] = useState(0);
  const [previewFrogKey, setPreviewFrogKey] = useState(0);
  const [previewFrogLine, setPreviewFrogLine] = useState<string>('Tap any expression to hear Aryan (VEXYL) + frog sync');

  // Generate audio for newly added text panel
  const [showGenerateText, setShowGenerateText] = useState(false);
  const [genText, setGenText] = useState('');
  const [genLang, setGenLang] = useState<SpeechLanguage>('sa');
  const [genKind, setGenKind] = useState<TtsKind>('sanskrit');
  const [genPriority, setGenPriority] = useState<1 | 2 | 3>(1);
  const [genCategory, setGenCategory] = useState('Custom Sanskrit Audio');
  const [generatingNewText, setGeneratingNewText] = useState(false);

  // Upload new entry panel & bulk uploader panel
  const [showNewUpload, setShowNewUpload] = useState(false);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [newText, setNewText] = useState('');
  const [newLang, setNewLang] = useState<SpeechLanguage>('sa');
  const [newKind, setNewKind] = useState<TtsKind>('sanskrit');
  const [newPriority, setNewPriority] = useState<1 | 2 | 3>(1);
  const [newCategory, setNewCategory] = useState('Pre-Generated Library');
  const [newWordId, setNewWordId] = useState('');
  const [newLesson, setNewLesson] = useState('');
  const [newAutoApprove, setNewAutoApprove] = useState(true);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [uploadingNew, setUploadingNew] = useState(false);

  // Link editor modal state
  const [linkingAsset, setLinkingAsset] = useState<AudioAssetRecord | null>(null);
  const [linkForm, setLinkForm] = useState({
    sourceText: '',
    linkedWordId: '',
    linkedLesson: '',
    category: '',
    priority: 2 as 1 | 2 | 3,
    kind: 'sanskrit' as TtsKind,
    notes: '',
  });

  // Settings form
  const [savingSettings, setSavingSettings] = useState(false);

  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    setBanner({ kind, text });
  }, []);

  const stopPreview = useCallback((skipStateUpdate = false) => {
    const audio = audioElRef.current;
    audioElRef.current = null;
    if (audio) {
      // Detach listeners BEFORE mutating src so resetting src never fires audio.onerror recursively
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    if (!skipStateUpdate && isMountedRef.current) {
      setPlayingAssetId(null);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopPreview(true);
    };
  }, [stopPreview]);

  useEffect(() => {
    fetch('/api/admin/audio/auth-status')
      .then((res) => res.json())
      .then((data) => setAuthStatus(data))
      .catch(() => setAuthError('Could not reach the audio management server.'));
  }, []);

  const authHeaders = useCallback(
    (extra?: Record<string, string>): Record<string, string> => ({
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    }),
    [token],
  );

  const fetchDashboardData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [ovRes, assetsRes] = await Promise.all([
        fetch('/api/admin/audio/overview', { headers: authHeaders() }),
        fetch('/api/admin/audio/assets', { headers: authHeaders() }),
      ]);
      if (ovRes.status === 401 || assetsRes.status === 401) {
        setToken(null);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (!ovRes.ok || !assetsRes.ok) {
        throw new Error('Could not load audio library data.');
      }
      const ovJson = (await ovRes.json()) as AdminOverview;
      const assetsJson = (await assetsRes.json()) as { assets: AudioAssetRecord[] };
      setOverview(ovJson);
      setAssets(assetsJson.assets);
      if (ovJson.batchStatus) {
        setBatchStatus(ovJson.batchStatus);
      }
      if (ovJson.bulkQueue) {
        setBulkQueue(ovJson.bulkQueue);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token, authHeaders, showToast]);

  useEffect(() => {
    if (token) {
      void fetchDashboardData();
    }
  }, [token, fetchDashboardData]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleLimit(60);
  }, [priorityFilter, statusFilter, languageFilter, sectionFilter, searchQuery]);

  // Poll batch generation status while a background batch is running
  useEffect(() => {
    if (!token || !batchStatus?.running) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/admin/audio/batch/status', { headers: authHeaders() });
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; batchStatus?: BatchGenerationStatus };
        if (data.batchStatus) {
          setBatchStatus(data.batchStatus);
          if (!data.batchStatus.running) {
            clearClientTtsCache();
            void fetchDashboardData();
          }
        }
      } catch {
        // ignore transient poll hiccup
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [token, batchStatus?.running, authHeaders, fetchDashboardData]);

  // Poll resumable bulk queue status while active
  useEffect(() => {
    if (!token || !bulkQueue || (!bulkQueue.workerActive && bulkQueue.status !== 'running')) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/admin/audio/bulk/status', { headers: authHeaders() });
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; bulkQueue?: BulkQueueStatus };
        if (data.bulkQueue) {
          setBulkQueue(data.bulkQueue);
          if (!data.bulkQueue.workerActive && data.bulkQueue.status !== 'running') {
            clearClientTtsCache();
            void fetchDashboardData();
          }
        }
      } catch {
        // ignore transient poll hiccup
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [token, bulkQueue?.workerActive, bulkQueue?.status, authHeaders, fetchDashboardData]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (authStatus?.setupRequired) {
      if (passcode.trim().length < 8) {
        setAuthError('Please enter at least 8 characters for the administrator passcode.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setAuthError('Passcodes do not match.');
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const endpoint = authStatus?.setupRequired
        ? '/api/admin/audio/setup'
        : '/api/admin/audio/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const payload = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !payload.token) {
        setAuthError(payload.error || 'Authentication failed.');
        return;
      }
      setToken(payload.token);
      setPasscode('');
      setConfirmPasscode('');
      setAuthStatus((prev) => (prev ? { ...prev, setupRequired: false } : prev));
    } catch {
      setAuthError('Could not connect to authentication endpoint.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    stopPreview();
    if (token) {
      await fetch('/api/admin/audio/logout', {
        method: 'POST',
        headers: authHeaders(),
      }).catch(() => {});
    }
    setToken(null);
    setOverview(null);
    setAssets([]);
  };

  const handlePreview = async (asset: AudioAssetRecord) => {
    if (!token || !asset.fileLocation) return;
    if (playingAssetId === asset.id) {
      stopPreview();
      return;
    }
    stopPreview();
    try {
      const res = await fetch(`/api/admin/audio/assets/${encodeURIComponent(asset.id)}/preview`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        showToast('error', 'Could not preview this audio file.');
        return;
      }
      const blob = await res.blob();
      if (!isMountedRef.current) return;
      const url = URL.createObjectURL(blob);
      activeObjectUrlRef.current = url;
      const audio = new Audio(url);
      audioElRef.current = audio;
      setPlayingAssetId(asset.id);
      audio.onended = () => {
        if (audioElRef.current !== audio) return;
        stopPreview();
      };
      audio.onerror = () => {
        if (audioElRef.current !== audio) return;
        stopPreview();
        showToast('error', 'Audio file failed to play in browser.');
      };
      await audio.play();
    } catch {
      stopPreview();
      if (isMountedRef.current) {
        showToast('error', 'Preview playback failed.');
      }
    }
  };

  const handleApprove = async (asset: AudioAssetRecord) => {
    if (!token) return;
    setBusyAssetId(asset.id);
    try {
      const res = await fetch(`/api/admin/audio/assets/${encodeURIComponent(asset.id)}/approve`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error || 'Could not approve asset.');
      }
      clearClientTtsCache();
      showToast('success', `Approved "${asset.sourceText}" (v${asset.audioVersion}).`);
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleReject = async (asset: AudioAssetRecord) => {
    if (!token) return;
    setBusyAssetId(asset.id);
    try {
      const res = await fetch(`/api/admin/audio/assets/${encodeURIComponent(asset.id)}/reject`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ reason: 'Rejected during pronunciation review' }),
      });
      if (!res.ok) throw new Error('Could not reject asset.');
      clearClientTtsCache();
      showToast('success', `Rejected "${asset.sourceText}". Learners will not hear it until replaced.`);
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Reject failed.');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleGenerate = async (asset: AudioAssetRecord, confirmOverwriteApproved = false) => {
    if (!token) return;
    if (!confirmOverwriteApproved && asset.approvalStatus === 'approved' && asset.fileLocation) {
      setOverwriteConfirm({ type: 'generate', asset });
      return;
    }
    setBusyAssetId(asset.id);
    try {
      const res = await fetch(`/api/admin/audio/assets/${encodeURIComponent(asset.id)}/generate`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ voice: 'Aryan (VEXYL)', confirmOverwriteApproved }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        error?: string;
        resolvedLocale?: string;
      };
      if (res.status === 409 && data.code === 'CONFIRM_OVERWRITE_APPROVED') {
        setOverwriteConfirm({ type: 'generate', asset });
        return;
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Generation skipped to protect ₹0 free budget.');
      }
      clearClientTtsCache();
      showToast(
        'success',
        `Generated "${asset.sourceText}" (${data.resolvedLocale || 'sa-IN'}) permanently. Previous versions are preserved for recovery.`,
      );
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Generation failed.');
      await fetchDashboardData();
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleSoftDelete = async (asset: AudioAssetRecord) => {
    if (!token || !asset.fileLocation) return;
    setBusyAssetId(asset.id);
    try {
      const res = await fetch(`/api/admin/audio/assets/${encodeURIComponent(asset.id)}/delete`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not remove audio file.');
      }
      clearClientTtsCache();
      showToast(
        'success',
        `Removed active recording for "${asset.sourceText}". You can restore it anytime from Deleted / Recoverable.`,
      );
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleRecover = async (asset: AudioAssetRecord, version?: number) => {
    if (!token) return;
    setBusyAssetId(asset.id);
    try {
      const res = await fetch(`/api/admin/audio/assets/${encodeURIComponent(asset.id)}/recover`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(version !== undefined ? { version } : {}),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; asset?: AudioAssetRecord };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not recover audio recording.');
      }
      clearClientTtsCache();
      showToast(
        'success',
        `Recovered recording for "${asset.sourceText}" (v${data.asset?.audioVersion ?? asset.audioVersion}).`,
      );
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Recovery failed.');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleSyncInventory = async () => {
    if (!token) return;
    setSyncingInventory(true);
    try {
      const res = await fetch('/api/admin/audio/inventory-sync', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        summary?: {
          totalInventoryItems: number;
          newlyAdded: number;
          alreadyPresent: number;
          alreadyStored: number;
        };
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Inventory sync failed.');
      }
      showToast(
        'success',
        `Inventory synced: ${data.summary?.totalInventoryItems ?? 0} total items (${data.summary?.newlyAdded ?? 0} newly detected, ${data.summary?.alreadyStored ?? 0} stored on disk).`,
      );
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Inventory sync failed.');
    } finally {
      setSyncingInventory(false);
    }
  };

  const handleStartBatch = async (override?: {
    mode?: 'sample' | 'feedback' | 'missing' | 'failed';
    batchSize?: number;
  }) => {
    if (!token) return;
    try {
      const res = await fetch('/api/admin/audio/batch/start', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          mode: override?.mode ?? batchMode,
          batchSize: override?.batchSize ?? batchSize,
          priority: batchPriority === 'all' ? undefined : Number(batchPriority),
          section: batchSection === 'all' ? undefined : batchSection,
          onlySanskrit: batchOnlySanskrit,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        batchStatus?: BatchGenerationStatus;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not start batch generation.');
      }
      if (data.batchStatus) {
        setBatchStatus(data.batchStatus);
      }
      showToast(
        'success',
        `Started manageable batch (${data.batchStatus?.totalPlanned ?? 0} items) using VEXYL Aryan (sa-IN).`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Batch start failed.');
    }
  };

  const handleStopBatch = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/admin/audio/batch/stop', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as { ok?: boolean; batchStatus?: BatchGenerationStatus };
      if (data.batchStatus) setBatchStatus(data.batchStatus);
      showToast('success', 'Stop requested — finishing active item cleanly and saving progress.');
    } catch {
      showToast('error', 'Could not stop batch cleanly.');
    }
  };

  const handleBulkQueueAction = async (
    action: 'start-all' | 'pause' | 'resume' | 'retry-failed',
  ) => {
    if (!token) return;
    try {
      const endpoint =
        action === 'start-all'
          ? '/api/admin/audio/bulk/start'
          : action === 'pause'
            ? '/api/admin/audio/bulk/pause'
            : action === 'resume'
              ? '/api/admin/audio/bulk/resume'
              : '/api/admin/audio/bulk/retry-failed';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body:
          action === 'start-all'
            ? JSON.stringify({
                scope: 'missing-sanskrit',
                concurrency: bulkConcurrency,
                onlySanskrit: batchOnlySanskrit,
              })
            : undefined,
      });
      const data = (await res.json()) as { ok?: boolean; bulkQueue?: BulkQueueStatus; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || 'Bulk queue action failed.');
      if (data.bulkQueue) setBulkQueue(data.bulkQueue);
      showToast(
        'success',
        action === 'pause'
          ? 'Resumable bulk queue paused and checkpoint saved.'
          : `Resumable bulk queue running (${data.bulkQueue?.totalQueued ?? 0} queued items).`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Bulk queue action failed.');
    }
  };

  const handleVerifyLibrary = async () => {
    if (!token) return;
    setVerifyingLibrary(true);
    try {
      const res = await fetch('/api/admin/audio/verify', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        verification?: LibraryVerificationReport;
        overview?: AdminOverview;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.verification) {
        throw new Error(data.error || 'Verification failed.');
      }
      setVerificationReport(data.verification);
      if (data.overview) setOverview(data.overview);
      showToast(
        'success',
        `Verified ${data.verification.validStoredFiles} valid audio files (${formatBytes(data.verification.totalStorageBytes)}). Missing: ${data.verification.missingFiles}, Corrupt: ${data.verification.corruptFiles.length}.`,
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Library verification failed.');
    } finally {
      setVerifyingLibrary(false);
    }
  };

  const handleDownloadLibraryZip = async () => {
    if (!token) return;
    setDownloadingZip(true);
    try {
      const res = await fetch('/api/admin/audio/export-zip?rebuild=1', {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Could not build or download audio library ZIP archive.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shabdafun-audio-library.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast(
        'success',
        `Downloaded shabdafun-audio-library.zip (${formatBytes(blob.size)}) with organized WAVs & manifest.`,
      );
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'ZIP download failed.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleGenerateNewTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !genText.trim()) return;
    setGeneratingNewText(true);
    try {
      const res = await fetch('/api/admin/audio/generate-text', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          sourceText: genText.trim(),
          languageCode: genLang,
          kind: genKind,
          priority: genPriority,
          category: genCategory.trim() || 'Custom Sanskrit Audio',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        asset?: AudioAssetRecord;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not generate audio for new text.');
      }
      clearClientTtsCache();
      setGenText('');
      setShowGenerateText(false);
      showToast(
        'success',
        `Generated & saved "${data.asset?.sourceText ?? genText.trim()}" permanently using VEXYL Aryan.`,
      );
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'New text generation failed.');
    } finally {
      setGeneratingNewText(false);
    }
  };

  const handlePreviewFrogExpr = (expr: FeedbackExpressionOverview) => {
    setPreviewFrogPose(expr.outcome === 'correct' ? 'happy' : 'wrong');
    setPreviewFrogEmotion(expr.emotion);
    setPreviewFrogKey((k) => k + 1);
    const sel = previewFrogFeedbackExpression(
      expr.id,
      expr.outcome === 'correct' ? 'गजः' : undefined,
      (s) => setPreviewFrogMouth(s.mouthOpen),
    );
    if (sel) {
      setPreviewFrogLine(sel.spokenLine);
    }
  };

  const handlePreviewRandomFrog = (outcome: 'correct' | 'wrong') => {
    setPreviewFrogPose(outcome === 'correct' ? 'happy' : 'wrong');
    setPreviewFrogKey((k) => k + 1);
    const sel = speakCompanionFeedback(
      outcome,
      (s) => setPreviewFrogMouth(s.mouthOpen),
      outcome === 'correct'
        ? { correctAnswerText: 'गजः', correctAnswerItemKey: 'word:gaja', context: 'learning' }
        : { context: 'learning' },
    );
    setPreviewFrogEmotion(sel.emotion);
    setPreviewFrogLine(sel.spokenLine);
  };

  const handleInlineUpload = async (
    asset: AudioAssetRecord,
    file: File,
    confirmOverwriteApproved = false,
  ) => {
    if (!token) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('error', 'Audio file exceeds the 5 MB upload limit.');
      return;
    }
    if (!confirmOverwriteApproved && asset.approvalStatus === 'approved' && asset.fileLocation) {
      setOverwriteConfirm({ type: 'upload', asset, file });
      return;
    }
    setBusyAssetId(asset.id);
    try {
      const audioBase64 = await readFileAsBase64(file);
      const res = await fetch('/api/admin/audio/upload', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          assetId: asset.id,
          audioBase64,
          autoApprove: false,
          confirmOverwriteApproved,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; asset?: AudioAssetRecord };
      if (res.status === 409) {
        setOverwriteConfirm({ type: 'upload', asset, file });
        return;
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Upload failed.');
      }
      clearClientTtsCache();
      showToast(
        'success',
        `Uploaded "${file.name}" for "${asset.sourceText}" (v${data.asset?.audioVersion ?? asset.audioVersion + 1}). Previous version archived for recovery.`,
      );
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleNewUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newFile || !newText.trim()) {
      showToast('error', 'Please enter Sanskrit text and choose an MP3/WAV file.');
      return;
    }
    if (newFile.size > 5 * 1024 * 1024) {
      showToast('error', 'Audio file must be 5 MB or smaller.');
      return;
    }
    setUploadingNew(true);
    try {
      const audioBase64 = await readFileAsBase64(newFile);
      const res = await fetch('/api/admin/audio/upload', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          sourceText: newText.trim(),
          languageCode: newLang,
          kind: newKind,
          priority: newPriority,
          category: newCategory.trim() || 'Uploaded Library',
          linkedWordId: newWordId.trim() || undefined,
          linkedLesson: newLesson.trim() || undefined,
          autoApprove: newAutoApprove,
          audioBase64,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Upload failed.');
      }
      clearClientTtsCache();
      setNewText('');
      setNewWordId('');
      setNewLesson('');
      setNewFile(null);
      setShowNewUpload(false);
      showToast('success', 'Uploaded and linked new audio asset.');
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingNew(false);
    }
  };

  const openLinkEditor = (asset: AudioAssetRecord) => {
    setLinkingAsset(asset);
    setLinkForm({
      sourceText: asset.sourceText,
      linkedWordId: asset.linkedWordId ?? '',
      linkedLesson: asset.linkedLesson ?? '',
      category: asset.category,
      priority: asset.priority,
      kind: asset.kind,
      notes: asset.notes ?? '',
    });
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !linkingAsset) return;
    setBusyAssetId(linkingAsset.id);
    try {
      const res = await fetch(
        `/api/admin/audio/assets/${encodeURIComponent(linkingAsset.id)}/link`,
        {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(linkForm),
        },
      );
      if (!res.ok) throw new Error('Could not update asset link.');
      clearClientTtsCache();
      setLinkingAsset(null);
      showToast('success', 'Updated asset metadata & curriculum link.');
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Link update failed.');
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleUpdateSettings = async (patch: Partial<AudioBudgetSettings>) => {
    if (!token) return;
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/audio/settings', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Could not save budget settings.');
      showToast('success', 'Updated ₹0 free-budget controls.');
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Settings update failed.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportMissing = async (format: 'csv' | 'json') => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/audio/export-missing?format=${format}`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `shabdafun-missing-sanskrit-audio.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', `Exported missing audio list as ${format.toUpperCase()}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleDownloadAsset = async (asset: AudioAssetRecord) => {
    if (!token || !asset.fileLocation) return;
    setBusyAssetId(asset.id);
    try {
      const res = await fetch(`/api/admin/audio/assets/${encodeURIComponent(asset.id)}/download`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error('Could not download audio recording.');
      const blob = await res.blob();
      const ext = asset.fileFormat || 'wav';
      const safeName = `${asset.id.replace(/[^a-zA-Z0-9_-]/g, '-')}-v${asset.audioVersion}.${ext}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', `Downloaded ${safeName}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setBusyAssetId(null);
    }
  };

  const availableSections = useMemo(() => {
    const counts = overview?.sectionCounts;
    if (counts && Object.keys(counts).length > 0) {
      return Object.keys(counts).sort();
    }
    return Array.from(new Set(assets.map((a) => a.section || a.category))).sort();
  }, [overview?.sectionCounts, assets]);

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (priorityFilter !== 'all' && String(a.priority) !== priorityFilter) return false;
      if (languageFilter !== 'all' && a.languageCode !== languageFilter) return false;
      if (sectionFilter !== 'all' && (a.section || a.category) !== sectionFilter) return false;
      if (statusFilter === 'approved' && !(a.approvalStatus === 'approved' && a.fileLocation))
        return false;
      if (statusFilter === 'stored' && !a.fileLocation) return false;
      if (
        statusFilter === 'pending_review' &&
        !(a.approvalStatus === 'pending_review' && a.fileLocation)
      )
        return false;
      if (
        statusFilter === 'missing_or_pending' &&
        Boolean(a.fileLocation && a.approvalStatus !== 'rejected' && a.approvalStatus !== 'outdated')
      )
        return false;
      if (statusFilter === 'failed' && a.generationStatus !== 'failed') return false;
      if (statusFilter === 'rejected' && a.approvalStatus !== 'rejected') return false;
      if (statusFilter === 'deleted' && !a.deletedBackup) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          a.sourceText.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          (a.section && a.section.toLowerCase().includes(q)) ||
          a.id.toLowerCase().includes(q) ||
          (a.linkedWordId && a.linkedWordId.toLowerCase().includes(q)) ||
          (a.linkedLesson && a.linkedLesson.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [assets, priorityFilter, languageFilter, sectionFilter, statusFilter, searchQuery]);

  // =========================================================================
  // Direct Learner Analytics View (Role-Gated via Firebase Admin Rules)
  // =========================================================================
  if (!token && adminTab === 'learners') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to ShabdaFun
            </button>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              ShabdaFun Admin Console
            </h1>
          </div>

          <div
            role="tablist"
            aria-label="Admin console sections"
            className="inline-flex items-center p-1 rounded-2xl bg-slate-200/80 dark:bg-[#2C2C2E] gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={false}
              onClick={() => setAdminTab('audio')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <FileAudio className="w-3.5 h-3.5" />
              Audio Library
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              onClick={() => setAdminTab('abhyasa')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <BookOpenCheck className="w-3.5 h-3.5" />
              Abhyāsa (7×25)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={true}
              onClick={() => setAdminTab('learners')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-xs cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Learner Analytics
            </button>
          </div>
        </div>

        <AdminLearnerAnalyticsPanel />
      </div>
    );
  }

  // =========================================================================
  // Auth Gate (First-Run Setup or Passcode Sign-In)
  // =========================================================================
  if (!token) {
    const isSetup = Boolean(authStatus?.setupRequired);
    return (
      <div className="max-w-lg mx-auto py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to ShabdaFun
          </button>

          <button
            type="button"
            onClick={() => setAdminTab('learners')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-xs font-extrabold text-[#007AFF] dark:text-sky-300 cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Open Learner Analytics
          </button>
        </div>

        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/12 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                ShabdaFun Admin Console
              </h1>
              <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">
                {isSetup
                  ? 'First-time setup: choose an administrator passcode to protect Sanskrit Audio Library, ₹0 quotas, and Abhyāsa (7×25) visual content.'
                  : 'Sign in with your administrator passcode to manage pre-generated Sanskrit audio, ₹0 quotas, and Abhyāsa (7×25) exercises.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-passcode"
                className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5"
              >
                {isSetup ? 'Create Administrator Passcode (8+ characters)' : 'Administrator Passcode'}
              </label>
              <input
                id="admin-passcode"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                required
                minLength={isSetup ? 8 : 1}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                placeholder="Enter passcode"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="admin-passcode-confirm"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5"
                >
                  Confirm Passcode
                </label>
                <input
                  id="admin-passcode-confirm"
                  type="password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Re-enter passcode"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            )}

            {authError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting || !authStatus}
              className="w-full py-2.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              {authSubmitting
                ? 'Verifying...'
                : isSetup
                  ? 'Save Passcode & Open Audio Admin'
                  : 'Sign In to Audio Admin'}
            </button>
          </form>

          <p className="text-xs text-slate-500 leading-relaxed">
            Sessions are kept strictly in browser memory (never stored in localStorage) and can
            also be configured via <code className="font-mono text-slate-700">ADMIN_AUDIO_PASSCODE</code>{' '}
            in server secrets.
          </p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // Authenticated Administrator Audio Dashboard
  // =========================================================================
  const quota = overview?.providerQuota;
  const settings = overview?.settings;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to ShabdaFun
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {adminTab === 'audio'
              ? 'Sanskrit Audio Library & ₹0 Budget Console'
              : adminTab === 'abhyasa'
                ? 'Visual Abhyāsa Content Manager (Sections 1–4)'
                : 'Learner Progress & Abhyāsa Analytics'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-400">
            {adminTab === 'audio'
              ? 'Cache-first playback, pre-generated library management, human pronunciation approval, and strict ₹0 monthly spending protection.'
              : adminTab === 'abhyasa'
                ? 'Manage all 24 visual Abhyāsa topics across Sections 1–4, upload MP4/image assets, preview, validate, and publish.'
                : 'Inspect registered learner progress, exercise completion averages, incomplete topics, and most frequently missed questions.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {adminTab === 'audio' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setShowGenerateText((v) => !v);
                  setShowNewUpload(false);
                  setShowBulkUpload(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                Generate New Text
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBulkUpload((v) => !v);
                  setShowNewUpload(false);
                  setShowGenerateText(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D655E] text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Bulk Upload (WAV / ZIP)
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNewUpload((v) => !v);
                  setShowGenerateText(false);
                  setShowBulkUpload(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Upload New Audio
              </button>
              <button
                type="button"
                onClick={() => void handleSyncInventory()}
                disabled={syncingInventory}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-semibold cursor-pointer"
              >
                <Layers className={`w-4 h-4 ${syncingInventory ? 'animate-spin' : ''}`} />
                {syncingInventory ? 'Syncing…' : 'Sync Inventory'}
              </button>
              <button
                type="button"
                onClick={() => void handleVerifyLibrary()}
                disabled={verifyingLibrary}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {verifyingLibrary ? 'Verifying…' : 'Verify Library'}
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadLibraryZip()}
                disabled={downloadingZip}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Archive className="w-4 h-4" />
                {downloadingZip ? 'Building ZIP…' : 'Download All (ZIP)'}
              </button>
              <button
                type="button"
                onClick={() => void handleExportMissing('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/12 hover:bg-slate-50 dark:hover:bg-[#3A3A3C] text-slate-700 dark:text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export Missing (CSV)
              </button>
              <button
                type="button"
                onClick={() => void handleExportMissing('json')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/12 hover:bg-slate-50 dark:hover:bg-[#3A3A3C] text-slate-700 dark:text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                JSON
              </button>
              <button
                type="button"
                onClick={() => void fetchDashboardData()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/12 hover:bg-slate-50 dark:hover:bg-[#3A3A3C] text-slate-700 dark:text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-slate-200 dark:hover:bg-[#3A3A3C] text-slate-700 dark:text-zinc-200 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Console Mode Switcher: Audio Library | Visual Abhyāsa (7×25) | Learner Analytics */}
      <div
        role="tablist"
        aria-label="Admin console sections"
        className="inline-flex flex-wrap items-center p-1 rounded-2xl bg-slate-200/80 dark:bg-[#2C2C2E] gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === 'audio'}
          onClick={() => setAdminTab('audio')}
          className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            adminTab === 'audio'
              ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FileAudio className="w-4 h-4" />
          Audio Library (₹0 Budget)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === 'abhyasa'}
          onClick={() => setAdminTab('abhyasa')}
          className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            adminTab === 'abhyasa'
              ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookOpenCheck className="w-4 h-4" />
          Abhyāsa Content (7×25)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === 'learners'}
          onClick={() => setAdminTab('learners')}
          className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            adminTab === 'learners'
              ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          Learner Analytics
        </button>
      </div>

      {adminTab === 'abhyasa' ? (
        <AdminAbhyasaManager
          token={token}
          onSessionExpired={() => {
            setToken(null);
            setAuthError('Session expired. Please sign in again.');
          }}
        />
      ) : adminTab === 'learners' ? (
        <AdminLearnerAnalyticsPanel />
      ) : (
        <div className="space-y-6">

      {banner && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 border ${
            banner.kind === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Key Metrics Row */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-slate-500">Total Assets</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {overview.counts.total}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              P1 {overview.byPriority[1].approved}/{overview.byPriority[1].total} · P2{' '}
              {overview.byPriority[2].approved}/{overview.byPriority[2].total} · P3{' '}
              {overview.byPriority[3].approved}/{overview.byPriority[3].total}
            </div>
          </div>

          <div className="bg-white border border-emerald-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-emerald-700">Approved Ready</div>
            <div className="text-2xl font-extrabold text-emerald-900 mt-1 tabular-nums">
              {overview.counts.approved}
            </div>
            <div className="text-[11px] text-emerald-700 mt-0.5">
              {overview.usage.cacheHits} zero-cost cache hits
            </div>
          </div>

          <div className="bg-white border border-amber-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-amber-700">Pending Review</div>
            <div className="text-2xl font-extrabold text-amber-900 mt-1 tabular-nums">
              {overview.counts.pendingReview}
            </div>
            <div className="text-[11px] text-amber-700 mt-0.5">Preview & approve</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-slate-500">Missing / Queued</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {overview.counts.missing}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {overview.counts.pendingRequests} awaiting quota/upload
            </div>
          </div>

          <div className="bg-white border border-rose-200 rounded-xl p-4">
            <div className="text-xs font-semibold text-rose-700">Failed Requests</div>
            <div className="text-2xl font-extrabold text-rose-900 mt-1 tabular-nums">
              {overview.counts.failed}
            </div>
            <div className="text-[11px] text-rose-700 mt-0.5">Retry or upload</div>
          </div>

          <div className="bg-emerald-950 text-white rounded-xl p-4">
            <div className="text-xs font-semibold text-emerald-200">Monthly Budget</div>
            <div className="text-2xl font-extrabold mt-1 tabular-nums">₹0</div>
            <div className="text-[11px] text-emerald-200 mt-0.5">
              {overview.usage.totalRequests} reqs · {overview.usage.totalCharacters} chars ({overview.usage.monthKey})
            </div>
          </div>
        </div>
      )}

      {/* Locked Approved Voice Configuration & Permanent Storage Summary */}
      {overview?.approvedVoice && (
        <section className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-700" />
              <h2 className="font-display text-base font-extrabold text-emerald-950">
                Locked Approved Voice & Permanent Storage
              </h2>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold">
              {overview.storageSummary?.totalStoredOnDisk ?? 0} Stored Permanently on Disk
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            <div className="bg-white/90 border border-emerald-200/80 rounded-xl px-3 py-2">
              <div className="text-[11px] font-semibold text-slate-500">Provider</div>
              <div className="font-bold text-slate-900 mt-0.5 truncate">
                {overview.approvedVoice.providerDisplayName}
              </div>
            </div>
            <div className="bg-white/90 border border-emerald-200/80 rounded-xl px-3 py-2">
              <div className="text-[11px] font-semibold text-slate-500">Pinned Model</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                {overview.approvedVoice.modelId}
              </div>
            </div>
            <div className="bg-white/90 border border-emerald-200/80 rounded-xl px-3 py-2">
              <div className="text-[11px] font-semibold text-slate-500">Approved Voice ID</div>
              <div className="font-mono font-bold text-emerald-800 mt-0.5">
                {overview.approvedVoice.voiceId}
              </div>
            </div>
            <div className="bg-white/90 border border-emerald-200/80 rounded-xl px-3 py-2">
              <div className="text-[11px] font-semibold text-slate-500">Sanskrit Locale</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                {overview.approvedVoice.sanskritLocale}
              </div>
            </div>
            <div className="bg-white/90 border border-emerald-200/80 rounded-xl px-3 py-2">
              <div className="text-[11px] font-semibold text-slate-500">Permanent Storage Root</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                {overview.approvedVoice.storageRoot}/
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Provider Quota & Strict ₹0 Budget Controls */}
      {quota && settings && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  Free-Tier Provider & ₹0 Quota Guardrails
                </h2>
              </div>
              <p className="text-xs text-slate-600">
                Active Provider: <strong>{quota.providerName}</strong> · Verified Sanskrit Locale:{' '}
                <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-800">
                  {quota.verifiedLocale ?? 'unverified'}
                </code>
              </p>
              <p className="text-xs text-slate-600">{quota.statusMessage}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  quota.canGenerateNow
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {quota.canGenerateNow
                  ? quota.providerId === 'vexyl-tts'
                    ? 'VEXYL_TTS Self-Hosted Ready (₹0)'
                    : `Free Generation Ready (${quota.remainingRequestsEstimate ?? 0} left today)`
                  : quota.cooldownActive
                    ? `Cooldown (${Math.ceil(quota.cooldownRemainingSec / 60)}m)`
                    : 'Manual / Queue-Only Active'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100 text-xs">
            <div className="space-y-2">
              <label className="block font-bold text-slate-700">Active Free Provider Adapter</label>
              <select
                value={settings.activeProviderId}
                disabled={savingSettings}
                onChange={(e) =>
                  void handleUpdateSettings({
                    activeProviderId: e.target.value as 'vexyl-tts' | 'manual-only',
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 font-medium"
              >
                <option value="vexyl-tts">
                  VEXYL_TTS Self-Hosted (Sole Provider · ai4bharat/indic-parler-tts · sa-IN)
                </option>
                <option value="manual-only">Pre-Generated & Admin Upload Only (Zero API)</option>
              </select>
              {settings.activeProviderId === 'vexyl-tts' && (
                <div className="pt-1 space-y-1">
                  <label className="block font-bold text-slate-700">
                    VEXYL Sanskrit Voice Style (sa-IN)
                  </label>
                  <select
                    value={settings.vexylVoiceStyle ?? 'formal'}
                    disabled={savingSettings}
                    onChange={(e) =>
                      void handleUpdateSettings({
                        vexylVoiceStyle: e.target.value as 'default' | 'warm' | 'formal',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 font-medium"
                  >
                    <option value="formal">Aryan — Sanskrit Speaker (Locked Default)</option>
                    <option value="default">Vasudha — Calm & Clear</option>
                    <option value="warm">Vasudha — Warm & Slow (Kids)</option>
                  </select>
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                Generated WAV clips are saved permanently on the server for all-time reuse (₹0 cap).
              </p>
            </div>

            <div className="space-y-2">
              <label className="block font-bold text-slate-700">
                Conservative Guardrails (Daily / Monthly Reqs)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] text-slate-500 block mb-0.5">
                    Daily ({quota.dailyUsed}/{settings.conservativeDailyRequestCap})
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    defaultValue={settings.conservativeDailyRequestCap}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val !== settings.conservativeDailyRequestCap) {
                        void handleUpdateSettings({ conservativeDailyRequestCap: val });
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block mb-0.5">
                    Monthly ({quota.monthlyUsed}/{settings.conservativeMonthlyRequestCap})
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    defaultValue={settings.conservativeMonthlyRequestCap}
                    onBlur={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val) && val !== settings.conservativeMonthlyRequestCap) {
                        void handleUpdateSettings({ conservativeMonthlyRequestCap: val });
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowLearnerOnDemandFreeGeneration}
                  disabled={savingSettings}
                  onChange={(e) =>
                    void handleUpdateSettings({
                      allowLearnerOnDemandFreeGeneration: e.target.checked,
                    })
                  }
                  className="mt-0.5"
                />
                <span className="text-slate-700 font-medium">
                  Allow learner-triggered on-demand free generation (rate-limited per learner)
                </span>
              </label>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.requireAdminApprovalForGeneratedPlayback}
                  disabled={savingSettings}
                  onChange={(e) =>
                    void handleUpdateSettings({
                      requireAdminApprovalForGeneratedPlayback: e.target.checked,
                    })
                  }
                  className="mt-0.5"
                />
                <span className="text-slate-700 font-medium">
                  Hold newly generated clips from learners until manually approved
                </span>
              </label>
            </div>
          </div>
        </section>
      )}

      {/* Frog Feedback Expression Previewer & Randomized Engine Test */}
      {overview?.feedbackExpressions && overview.feedbackExpressions.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <MandukaFrog
                  pose={previewFrogPose}
                  emotion={previewFrogEmotion}
                  mouthOpen={previewFrogMouth}
                  reactionKey={previewFrogKey}
                  className="w-14 h-14"
                />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  Frog Feedback Expressions &amp; Lip-Sync Preview
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 font-devanagari">
                  {previewFrogLine}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handlePreviewRandomFrog('correct')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Test: गजः + Random Praise
              </button>
              <button
                type="button"
                onClick={() => handlePreviewRandomFrog('wrong')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Test: Random Wrong
              </button>
              <button
                type="button"
                disabled={Boolean(batchStatus?.running) || !quota?.canGenerateNow}
                onClick={() => void handleStartBatch({ mode: 'feedback', batchSize: 6 })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate Missing Frog Clips
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {overview.feedbackExpressions.map((expr) => (
              <div
                key={expr.id}
                className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                  expr.outcome === 'correct'
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : 'bg-amber-50/40 border-amber-200'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-devanagari text-base font-extrabold text-slate-900 truncate">
                    {expr.text}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {expr.iast} · {expr.english}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        expr.stored
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {expr.stored ? 'Stored Permanently' : 'Missing'}
                    </span>
                    <span className="text-[10px] text-slate-500">{expr.emotion}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handlePreviewFrogExpr(expr)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Play
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Manageable Batch Generation & Section Coverage */}
      {overview && (
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-indigo-600" />
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  Manageable VEXYL Batch Audio Generation (Aryan · sa-IN)
                </h2>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Generates missing or failed Sanskrit recordings sequentially with automatic WAV verification and permanent storage. Existing approved recordings are never overwritten.
              </p>
            </div>
            {overview.counts.deletedRecoverable ? (
              <button
                type="button"
                onClick={() => setStatusFilter('deleted')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {overview.counts.deletedRecoverable} Recoverable Deleted Audio
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs items-end">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Batch Mode</label>
              <select
                value={batchMode}
                disabled={Boolean(batchStatus?.running)}
                onChange={(e) =>
                  setBatchMode(e.target.value as 'sample' | 'feedback' | 'missing' | 'failed')
                }
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                <option value="sample">Sample Batch (Verify First)</option>
                <option value="feedback">Frog Feedback Clips</option>
                <option value="missing">Missing Audio Batch</option>
                <option value="failed">Retry Failed Items</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Batch Size</label>
              <select
                value={batchSize}
                disabled={Boolean(batchStatus?.running)}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                <option value={5}>5 items</option>
                <option value={10}>10 items</option>
                <option value={25}>25 items</option>
                <option value={50}>50 items</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Priority</label>
              <select
                value={batchPriority}
                disabled={Boolean(batchStatus?.running)}
                onChange={(e) => setBatchPriority(e.target.value as 'all' | '1' | '2' | '3')}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                <option value="all">All Priorities</option>
                <option value="1">Priority 1</option>
                <option value="2">Priority 2</option>
                <option value="3">Priority 3</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Section</label>
              <select
                value={batchSection}
                disabled={Boolean(batchStatus?.running)}
                onChange={(e) => setBatchSection(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
              >
                <option value="all">All Sections</option>
                {availableSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 py-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={batchOnlySanskrit}
                disabled={Boolean(batchStatus?.running)}
                onChange={(e) => setBatchOnlySanskrit(e.target.checked)}
              />
              Sanskrit (sa-IN) only
            </label>

            <div>
              {batchStatus?.running ? (
                <button
                  type="button"
                  onClick={() => void handleStopBatch()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop Batch
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!quota?.canGenerateNow}
                  onClick={() => void handleStartBatch()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Start Batch
                </button>
              )}
            </div>
          </div>

          {batchStatus && (batchStatus.running || batchStatus.totalPlanned > 0) && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-800">
                  {batchStatus.running
                    ? `Generating (${batchStatus.completed}/${batchStatus.totalPlanned})…`
                    : `Last Batch (${batchStatus.mode}): ${batchStatus.completed}/${batchStatus.totalPlanned} completed`}
                </span>
                <span className="text-slate-600 tabular-nums">
                  <strong className="text-emerald-700">{batchStatus.succeeded}</strong> saved ·{' '}
                  <strong className="text-rose-700">{batchStatus.failed}</strong> failed ·{' '}
                  <strong>{batchStatus.skipped}</strong> skipped
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{
                    width: `${
                      batchStatus.totalPlanned > 0
                        ? Math.min(100, Math.round((batchStatus.completed / batchStatus.totalPlanned) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
              {batchStatus.currentText && batchStatus.running && (
                <div className="text-slate-600">
                  Active clip: <span className="font-devanagari font-bold text-slate-900">{batchStatus.currentText}</span>
                </div>
              )}
              {batchStatus.recentErrors.length > 0 && (
                <div className="pt-1 space-y-1">
                  <div className="font-bold text-rose-700">Recent Batch Errors:</div>
                  {batchStatus.recentErrors.slice(-4).map((err, i) => (
                    <div key={`${err.assetId}-${i}`} className="text-[11px] text-rose-700">
                      <span className="font-devanagari font-semibold">{err.sourceText}</span>: {err.error}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Resumable Full-Library Bulk Queue & Sanskrit Extraction Breakdown */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <span className="font-extrabold text-slate-900">
                  Persisted Resumable Bulk Queue:
                </span>{' '}
                <span className="text-slate-600">
                  {overview.sanskritSummary
                    ? `${overview.sanskritSummary.totalSanskritStored}/${overview.sanskritSummary.totalSanskrit} Sanskrit items stored (${overview.sanskritSummary.totalSanskritPending} remaining)`
                    : 'Ready'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={bulkConcurrency}
                  disabled={Boolean(bulkQueue?.workerActive || bulkQueue?.status === 'running')}
                  onChange={(e) => setBulkConcurrency(Number(e.target.value) === 2 ? 2 : 1)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value={1}>Concurrency: 1</option>
                  <option value={2}>Concurrency: 2</option>
                </select>
                {bulkQueue?.workerActive || bulkQueue?.status === 'running' ? (
                  <button
                    type="button"
                    onClick={() => void handleBulkQueueAction('pause')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Pause Bulk Queue
                  </button>
                ) : (
                  <>
                    {bulkQueue &&
                      bulkQueue.status === 'paused' &&
                      bulkQueue.remainingCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleBulkQueueAction('resume')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Resume ({bulkQueue.remainingCount} left)
                        </button>
                      )}
                    <button
                      type="button"
                      disabled={!quota?.canGenerateNow}
                      onClick={() => void handleBulkQueueAction('start-all')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Queue All Missing Sanskrit
                    </button>
                    {((bulkQueue?.failedCount ?? 0) > 0 ||
                      (overview.sanskritSummary?.totalSanskritFailed ?? 0) > 0) && (
                      <button
                        type="button"
                        onClick={() => void handleBulkQueueAction('retry-failed')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Retry Failed
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {overview.sanskritSummary && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {Object.entries(overview.sanskritSummary.byContentType).map(([ct, counts]) => (
                  <span
                    key={ct}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-bold"
                  >
                    {ct}: {counts.stored}/{counts.total}
                  </span>
                ))}
                {overview.storageSummary?.totalStorageBytes ? (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                    Disk: {formatBytes(overview.storageSummary.totalStorageBytes)}
                  </span>
                ) : null}
              </div>
            )}

            {bulkQueue && bulkQueue.totalQueued > 0 && (
              <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-indigo-950">
                    Bulk Queue ({bulkQueue.status.toUpperCase()}): {bulkQueue.cursorIndex}/{bulkQueue.totalQueued} ({bulkQueue.progressPercent}%)
                  </span>
                  <span className="text-indigo-800 tabular-nums">
                    <strong>{bulkQueue.completedCount}</strong> saved · <strong>{bulkQueue.failedCount}</strong> failed ·{' '}
                    <strong>{bulkQueue.skippedCount}</strong> skipped
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-indigo-200 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${bulkQueue.progressPercent}%` }}
                  />
                </div>
                {bulkQueue.currentSourceTexts.length > 0 && bulkQueue.workerActive && (
                  <div className="text-indigo-900">
                    Active: <span className="font-devanagari font-bold">{bulkQueue.currentSourceTexts.join(' · ')}</span>
                  </div>
                )}
              </div>
            )}

            {verificationReport && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-900">
                Library Verification: {verificationReport.validStoredFiles} valid audio ({verificationReport.validSanskritStoredFiles} Sanskrit) ·{' '}
                {verificationReport.missingFiles} missing · {verificationReport.corruptFiles.length} corrupt ·{' '}
                {formatBytes(verificationReport.totalStorageBytes)} ({verificationReport.totalDurationSec.toFixed(1)}s total audio)
              </div>
            )}
          </div>
        </section>
      )}

      {/* Generate Audio for Newly Added Text Panel */}
      {showGenerateText && (
        <form
          onSubmit={handleGenerateNewTextSubmit}
          className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              Generate &amp; Permanently Store Audio for Newly Added Text (VEXYL Aryan)
            </h2>
            <button
              type="button"
              onClick={() => setShowGenerateText(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Exact Sanskrit Text (Devanagari) *
              </label>
              <input
                type="text"
                required
                value={genText}
                onChange={(e) => setGenText(e.target.value)}
                placeholder="e.g., बालकः पठति। or सुन्दरम्!"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-devanagari text-sm"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Speech Kind</label>
              <select
                value={genKind}
                onChange={(e) => setGenKind(e.target.value as TtsKind)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option value="sanskrit">Vocabulary Word</option>
                <option value="sentence">Sanskrit Sentence / Q&amp;A</option>
                <option value="sutra">Pāṇini Sūtra</option>
                <option value="shloka">Śloka</option>
                <option value="instruction">Instruction</option>
                <option value="companion-correct">Frog Praise</option>
                <option value="companion-wrong">Frog Wrong Reaction</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Language &amp; Priority</label>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={genLang}
                  onChange={(e) => setGenLang(e.target.value as SpeechLanguage)}
                  className="px-2 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="sa">sa-IN</option>
                  <option value="en">en</option>
                </select>
                <select
                  value={genPriority}
                  onChange={(e) => setGenPriority(Number(e.target.value) as 1 | 2 | 3)}
                  className="px-2 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value={1}>P1</option>
                  <option value={2}>P2</option>
                  <option value={3}>P3</option>
                </select>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Section / Category</label>
              <input
                type="text"
                value={genCategory}
                onChange={(e) => setGenCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              />
            </div>

            <div className="md:col-span-2 flex items-end justify-end">
              <button
                type="submit"
                disabled={generatingNewText || !quota?.canGenerateNow}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                {generatingNewText ? 'Generating with VEXYL Aryan…' : 'Generate & Save Permanently'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Bulk WAV / ZIP Audio Uploader Panel */}
      {showBulkUpload && (
        <AdminBulkAudioUploader
          authHeaders={authHeaders}
          onClose={() => setShowBulkUpload(false)}
          onComplete={fetchDashboardData}
          onToast={showToast}
        />
      )}

      {/* Upload New Audio Panel */}
      {showNewUpload && (
        <form
          onSubmit={handleNewUploadSubmit}
          className="bg-sky-50/70 border border-sky-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              Upload Pre-Generated Sanskrit Audio (MP3 / WAV / OGG / M4A)
            </h2>
            <button
              type="button"
              onClick={() => setShowNewUpload(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Exact Sanskrit Devanagari (or Instruction) Text *
              </label>
              <input
                type="text"
                required
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                placeholder="e.g., गजः or अकः सवर्णे दीर्घः"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-devanagari text-sm"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Audio File (Max 5 MB) *</label>
              <input
                type="file"
                required
                accept="audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a"
                onChange={(e) => setNewFile(e.target.files?.[0] ?? null)}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Language</label>
              <select
                value={newLang}
                onChange={(e) => setNewLang(e.target.value as SpeechLanguage)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option value="sa">Sanskrit (sa)</option>
                <option value="en">English (en)</option>
                <option value="kn">Kannada (kn)</option>
                <option value="hi">Hindi (hi)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Speech Kind</label>
              <select
                value={newKind}
                onChange={(e) => setNewKind(e.target.value as TtsKind)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option value="sanskrit">Vocabulary Word</option>
                <option value="sutra">Pāṇini Sūtra</option>
                <option value="shloka">Śloka</option>
                <option value="subhashita">Subhāṣita</option>
                <option value="sentence">Sanskrit Sentence</option>
                <option value="instruction">Classroom Instruction</option>
                <option value="companion-correct">Companion Correct (उत्तमम्!)</option>
                <option value="companion-wrong">Companion Wrong</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Priority Tier</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(Number(e.target.value) as 1 | 2 | 3)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option value={1}>Priority 1 (Core Feedback / Alphabet / Numbers / Colors)</option>
                <option value={2}>Priority 2 (Everyday Vocabulary / Animals / Fruits)</option>
                <option value={3}>Priority 3 (Sutras / Grammar / Shlokas / Stories)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Category</label>
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Linked Word ID (Optional)</label>
              <input
                type="text"
                value={newWordId}
                onChange={(e) => setNewWordId(e.target.value)}
                placeholder="e.g., gaja"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Linked Lesson (Optional)</label>
              <input
                type="text"
                value={newLesson}
                onChange={(e) => setNewLesson(e.target.value)}
                placeholder="e.g., Animals & Birds"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newAutoApprove}
                onChange={(e) => setNewAutoApprove(e.target.checked)}
              />
              Mark uploaded human/pre-verified recording as Approved immediately
            </label>
            <button
              type="submit"
              disabled={uploadingNew}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {uploadingNew ? 'Uploading...' : 'Save Audio to Library'}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(['all', '1', '2', '3'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPriorityFilter(p)}
              className={`px-3 py-1.5 rounded-lg font-bold border transition-colors cursor-pointer ${
                priorityFilter === p
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {p === 'all' ? 'All Priorities' : `Priority ${p}`}
            </button>
          ))}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
          >
            <option value="all">All Statuses</option>
            <option value="stored">Stored on Disk</option>
            <option value="approved">Approved Only</option>
            <option value="pending_review">Pending Review</option>
            <option value="missing_or_pending">Missing / Pending Queue</option>
            <option value="failed">Failed Generations</option>
            <option value="rejected">Rejected</option>
            <option value="deleted">Deleted / Recoverable</option>
          </select>

          <select
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value as 'all' | 'sa' | 'en')}
            aria-label="Filter by language"
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
          >
            <option value="all">All Languages</option>
            <option value="sa">Sanskrit (sa-IN)</option>
            <option value="en">English Support</option>
          </select>

          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            aria-label="Filter by section"
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold max-w-[200px]"
          >
            <option value="all">All Sections</option>
            {availableSections.map((sec) => (
              <option key={sec} value={sec}>
                {sec}
              </option>
            ))}
          </select>
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Sanskrit word, section, lesson..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      {/* Assets List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing <strong className="text-slate-800">{Math.min(visibleLimit, filteredAssets.length)}</strong> of{' '}
            <strong className="text-slate-800">{filteredAssets.length}</strong> matching ({assets.length} total catalog)
          </span>
          <span>Click Preview before approving generated Sanskrit speech</span>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredAssets.slice(0, visibleLimit).map((asset) => {
            const isBusy = busyAssetId === asset.id;
            const isPlaying = playingAssetId === asset.id;
            const hasFile = Boolean(asset.fileLocation);
            const hasRecovery = Boolean(asset.deletedBackup) || Boolean(asset.previousVersions && asset.previousVersions.length > 0);

            return (
              <div
                key={asset.id}
                className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold">
                      P{asset.priority}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 text-[11px] font-semibold">
                      {asset.languageCode} · {asset.kind}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">{asset.category}</span>
                    {asset.linkedLesson && (
                      <span className="text-xs text-slate-400">· {asset.linkedLesson}</span>
                    )}
                    {asset.requestCount > 0 && (
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                        {asset.requestCount} learner taps
                      </span>
                    )}
                  </div>

                  <div className="font-devanagari text-lg font-extrabold text-slate-900 break-words">
                    {asset.sourceText}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span>
                      ID: <code className="font-mono text-slate-700">{asset.id}</code>
                    </span>
                    <span>v{asset.audioVersion}</span>
                    <span>Voice: {asset.voiceName}</span>
                    {asset.modelId && (
                      <span>
                        Model: <code className="font-mono text-slate-700">{asset.modelId}</code>
                      </span>
                    )}
                    <span>Provider: {asset.providerName}</span>
                    {asset.fileFormat && (
                      <span>
                        {asset.fileFormat.toUpperCase()} ({formatBytes(asset.fileSizeBytes)})
                      </span>
                    )}
                    {asset.fileLocation && (
                      <span title={asset.publicUrl ?? asset.fileLocation}>
                        Path: <code className="font-mono text-emerald-700">{asset.fileLocation}</code>
                      </span>
                    )}
                    <span title={asset.cacheKey}>
                      Key: <code className="font-mono">{asset.cacheKey.slice(0, 10)}</code>
                    </span>
                  </div>

                  {asset.lastError && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {asset.lastError}
                    </div>
                  )}
                </div>

                {/* Status Badges + Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {/* Status Indicator */}
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      asset.approvalStatus === 'approved' && hasFile
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : asset.approvalStatus === 'pending_review' && hasFile
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : asset.approvalStatus === 'rejected'
                            ? 'bg-rose-50 border-rose-200 text-rose-800'
                            : asset.generationStatus === 'failed'
                              ? 'bg-rose-50 border-rose-200 text-rose-800'
                              : 'bg-slate-100 border-slate-200 text-slate-600'
                    }`}
                  >
                    {asset.approvalStatus === 'approved' && hasFile
                      ? 'Approved'
                      : asset.approvalStatus === 'pending_review' && hasFile
                        ? 'Needs Review'
                        : asset.approvalStatus === 'rejected'
                          ? 'Rejected'
                          : asset.approvalStatus === 'outdated'
                            ? 'Outdated'
                            : asset.generationStatus === 'failed'
                              ? 'Failed'
                              : asset.generationStatus === 'pending'
                                ? 'Pending Queue'
                                : 'Missing'}
                  </span>

                  {/* Preview */}
                  {hasFile && (
                    <button
                      type="button"
                      onClick={() => void handlePreview(asset)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold cursor-pointer"
                    >
                      {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {isPlaying ? 'Stop' : 'Preview'}
                    </button>
                  )}

                  {/* Download */}
                  {hasFile && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDownloadAsset(asset)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  )}

                  {/* Approve */}
                  {hasFile && asset.approvalStatus !== 'approved' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleApprove(asset)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </button>
                  )}

                  {/* Reject */}
                  {hasFile && asset.approvalStatus !== 'rejected' && asset.kind !== 'sfx' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleReject(asset)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-50 disabled:opacity-50 text-rose-700 text-xs font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  )}

                  {/* Manual Upload */}
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer">
                    <FileAudio className="w-3.5 h-3.5" />
                    Upload
                    <input
                      type="file"
                      className="hidden"
                      accept="audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a"
                      disabled={isBusy}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleInlineUpload(asset, file);
                      }}
                    />
                  </label>

                  {/* Controlled Free-Quota Generate / Retry / Regenerate */}
                  {asset.kind !== 'sfx' && (
                    <button
                      type="button"
                      disabled={isBusy || !quota?.canGenerateNow}
                      title={
                        quota?.canGenerateNow
                          ? 'Generate or regenerate using verified free quota (₹0)'
                          : 'Free quota unavailable or manual-only mode active'
                      }
                      onClick={() => void handleGenerate(asset)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 disabled:opacity-40 text-indigo-800 text-xs font-semibold cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {hasFile ? 'Regenerate' : asset.generationStatus === 'failed' ? 'Retry' : 'Generate'}
                    </button>
                  )}

                  {/* Soft Delete (Archives for Recovery) */}
                  {hasFile && asset.kind !== 'sfx' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSoftDelete(asset)}
                      title="Remove active audio (kept safely in recovery backup)"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-50 text-rose-700 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}

                  {/* Recover Deleted / Previous Version */}
                  {hasRecovery && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRecover(asset)}
                      title={
                        asset.deletedBackup
                          ? `Restore deleted v${asset.deletedBackup.version}`
                          : `Restore previous v${asset.previousVersions?.[0]?.version ?? 1}`
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 disabled:opacity-50 text-amber-900 text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {asset.deletedBackup ? 'Recover Deleted' : 'Restore Previous'}
                    </button>
                  )}

                  {/* Link Word / Lesson */}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => openLinkEditor(asset)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    Link
                  </button>
                </div>
              </div>
            );
          })}

          {filteredAssets.length > visibleLimit && (
            <div className="p-4 text-center bg-slate-50/70">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 60)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Show 60 More ({filteredAssets.length - visibleLimit} remaining)
              </button>
            </div>
          )}

          {filteredAssets.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500">
              No audio assets match the current filters.
            </div>
          )}
        </div>
      </div>

      {/* Confirm Overwrite Approved Recording Modal */}
      {overwriteConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-amber-200 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-lg font-extrabold text-slate-900">
                  Replace Approved Recording?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  <strong className="font-devanagari text-sm text-slate-900">
                    {overwriteConfirm.asset.sourceText}
                  </strong>{' '}
                  already has an approved recording (v{overwriteConfirm.asset.audioVersion},{' '}
                  {overwriteConfirm.asset.voiceName}). Confirming will archive the current file so
                  you can restore it anytime.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOverwriteConfirm(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = overwriteConfirm;
                  setOverwriteConfirm(null);
                  if (target.type === 'generate') {
                    void handleGenerate(target.asset, true);
                  } else {
                    void handleInlineUpload(target.asset, target.file, true);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirm &amp; Archive Previous
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link Word / Lesson Modal */}
      {linkingAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveLink}
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-display text-lg font-extrabold text-slate-900">
              Link Audio Asset to Sanskrit Word or Lesson
            </h3>
            <p className="text-xs text-slate-500">
              Changing the exact source text or speech kind creates a new audio version and marks the old clip outdated so learners never hear mismatched audio.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Exact Source Text</label>
                <input
                  type="text"
                  required
                  value={linkForm.sourceText}
                  onChange={(e) => setLinkForm((f) => ({ ...f, sourceText: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-devanagari text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Word ID</label>
                  <input
                    type="text"
                    value={linkForm.linkedWordId}
                    onChange={(e) => setLinkForm((f) => ({ ...f, linkedWordId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority</label>
                  <select
                    value={linkForm.priority}
                    onChange={(e) =>
                      setLinkForm((f) => ({ ...f, priority: Number(e.target.value) as 1 | 2 | 3 }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value={1}>Priority 1</option>
                    <option value={2}>Priority 2</option>
                    <option value={3}>Priority 3</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Lesson / Context</label>
                <input
                  type="text"
                  value={linkForm.linkedLesson}
                  onChange={(e) => setLinkForm((f) => ({ ...f, linkedLesson: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Category</label>
                <input
                  type="text"
                  value={linkForm.category}
                  onChange={(e) => setLinkForm((f) => ({ ...f, category: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLinkingAsset(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
              >
                Save Link
              </button>
            </div>
          </form>
        </div>
      )}
        </div>
      )}
    </div>
  );
};
