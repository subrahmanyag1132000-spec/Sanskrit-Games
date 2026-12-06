import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileAudio,
  Link2,
  Lock,
  LogOut,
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
} from 'lucide-react';
import { clearClientTtsCache } from '../utils/sound';
import { AdminAbhyasaManager } from './abhyasa/AdminAbhyasaManager';
import { AdminLearnerAnalyticsPanel } from './admin/AdminLearnerAnalyticsPanel';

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

interface AudioAssetRecord {
  id: string;
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  priority: 1 | 2 | 3;
  category: string;
  linkedWordId?: string;
  linkedLesson?: string;
  voiceName: string;
  providerName: string;
  providerId?: string;
  modelId?: string;
  resolvedLocale?: string;
  storageFolder?: string;
  publicUrl?: string | null;
  assetVersionKey?: string;
  fileLocation: string | null;
  fileFormat: 'wav' | 'mp3' | 'ogg' | 'm4a' | null;
  fileSizeBytes: number;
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
}

interface AudioBudgetSettings {
  monthlySpendingLimitInr: 0;
  activeProviderId: 'gemini-free-tier' | 'manual-only';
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
    folderCounts: Record<string, { total: number; stored: number }>;
    audit?: {
      preservedPreGenerated: number;
      migratedKoreFiles: number;
      quarantinedZephyrFiles: number;
      reconciledMissingLinks: number;
    };
  };
  counts: {
    total: number;
    approved: number;
    pendingReview: number;
    missing: number;
    pendingRequests: number;
    failed: number;
    activeQueueCount: number;
  };
  byPriority: {
    1: { total: number; approved: number };
    2: { total: number; approved: number };
    3: { total: number; approved: number };
  };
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
  const [searchQuery, setSearchQuery] = useState('');

  // Preview audio state
  const [playingAssetId, setPlayingAssetId] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  // Per-row busy state
  const [busyAssetId, setBusyAssetId] = useState<string | null>(null);

  // Upload new entry panel
  const [showNewUpload, setShowNewUpload] = useState(false);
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

  const handleGenerate = async (asset: AudioAssetRecord) => {
    if (!token) return;
    setBusyAssetId(asset.id);
    try {
      const res = await fetch(`/api/admin/audio/assets/${encodeURIComponent(asset.id)}/generate`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ voice: 'Kore' }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; resolvedLocale?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Generation skipped to protect ₹0 free budget.');
      }
      clearClientTtsCache();
      showToast(
        'success',
        `Generated "${asset.sourceText}" (${data.resolvedLocale || 'sa-IN'}). Please preview and approve before publishing.`,
      );
      await fetchDashboardData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Generation failed.');
      await fetchDashboardData();
    } finally {
      setBusyAssetId(null);
    }
  };

  const handleInlineUpload = async (asset: AudioAssetRecord, file: File) => {
    if (!token) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('error', 'Audio file exceeds the 5 MB upload limit.');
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
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; asset?: AudioAssetRecord };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Upload failed.');
      }
      clearClientTtsCache();
      showToast(
        'success',
        `Uploaded "${file.name}" for "${asset.sourceText}" (v${data.asset?.audioVersion ?? asset.audioVersion + 1}). Preview and click Approve to publish.`,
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

  const filteredAssets = useMemo(() => {
    return assets.filter((a) => {
      if (priorityFilter !== 'all' && String(a.priority) !== priorityFilter) return false;
      if (statusFilter === 'approved' && !(a.approvalStatus === 'approved' && a.fileLocation))
        return false;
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
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          a.sourceText.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.id.toLowerCase().includes(q) ||
          (a.linkedWordId && a.linkedWordId.toLowerCase().includes(q)) ||
          (a.linkedLesson && a.linkedLesson.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [assets, priorityFilter, statusFilter, searchQuery]);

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
                onClick={() => setShowNewUpload((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Upload New Audio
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
                  ? `Free Generation Ready (${quota.remainingRequestsEstimate ?? 0} left today)`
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
                    activeProviderId: e.target.value as 'gemini-free-tier' | 'manual-only',
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 font-medium"
              >
                <option value="gemini-free-tier">Gemini Free-Tier TTS (sa-IN Verified)</option>
                <option value="manual-only">Pre-Generated & Admin Upload Only (Zero API)</option>
              </select>
              <p className="text-[11px] text-slate-500">
                Paid endpoints and automatic paid fallbacks are permanently disabled (₹0 cap).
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
            <option value="approved">Approved Only</option>
            <option value="pending_review">Pending Review</option>
            <option value="missing_or_pending">Missing / Pending Queue</option>
            <option value="failed">Failed</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Sanskrit word, category, lesson..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      {/* Assets List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Showing <strong className="text-slate-800">{filteredAssets.length}</strong> of{' '}
            {assets.length} audio assets
          </span>
          <span>Click Preview before approving generated Sanskrit speech</span>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredAssets.map((asset) => {
            const isBusy = busyAssetId === asset.id;
            const isPlaying = playingAssetId === asset.id;
            const hasFile = Boolean(asset.fileLocation);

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

          {filteredAssets.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500">
              No audio assets match the current filters.
            </div>
          )}
        </div>
      </div>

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
