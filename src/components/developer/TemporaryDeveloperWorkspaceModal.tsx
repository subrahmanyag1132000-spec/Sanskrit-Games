import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileAudio,
  FileImage,
  FilePlus2,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import type {
  CatalogMappingItem,
  DeveloperSubmission,
  ProposedContentPayload,
  SubmissionChangeType,
  SubmissionStatus,
  TempDeveloperAccessEvaluation,
} from '../../../shared/tempDeveloperTypes';

type WorkspaceTab = 'upload' | 'submissions' | 'catalog';

const CHANGE_TYPE_OPTIONS: Array<{
  value: SubmissionChangeType;
  label: string;
  helper: string;
  accepts: string;
  isContent?: boolean;
}> = [
  {
    value: 'vocabulary_audio',
    label: 'Vocabulary Pronunciation Audio',
    helper: 'Upload WAV, MP3, OGG, M4A, or WebM for a Sanskrit vocabulary word.',
    accepts: 'audio/*',
  },
  {
    value: 'question_audio',
    label: 'Abhyāsa Question Audio',
    helper: 'Upload pronunciation audio for an Abhyāsa question prompt.',
    accepts: 'audio/*',
  },
  {
    value: 'answer_audio',
    label: 'Abhyāsa Answer Option Audio',
    helper: 'Upload pronunciation audio for an Abhyāsa answer choice.',
    accepts: 'audio/*',
  },
  {
    value: 'image_asset',
    label: 'Image Asset',
    helper: 'Upload PNG, JPG, WebP, GIF, or script-free SVG illustration.',
    accepts: 'image/*',
  },
  {
    value: 'animation_asset',
    label: 'Animation Asset',
    helper: 'Upload animated WebP, GIF, script-free SVG, WebM, or MP4 (max 4 MB).',
    accepts: 'image/webp,image/gif,image/svg+xml,video/webm,video/mp4',
  },
  {
    value: 'learning_asset',
    label: 'Other Learning Asset',
    helper: 'Upload supporting image, animation, or short clip for a lesson item.',
    accepts: 'image/*,video/webm,video/mp4',
  },
  {
    value: 'proposed_vocabulary',
    label: 'Proposed New Vocabulary',
    helper: 'Propose a new Sanskrit word (एकवचनम् & बहुवचनम् only) with optional audio/image.',
    accepts: 'audio/*,image/*',
    isContent: true,
  },
  {
    value: 'proposed_content',
    label: 'Proposed Learning Content',
    helper: 'Propose a new sentence, story, subhashita, grammar note, or instruction.',
    accepts: 'audio/*,image/*',
    isContent: true,
  },
];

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

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export const TemporaryDeveloperWorkspaceModal: React.FC = () => {
  const {
    showStagingWorkspace,
    closeStagingWorkspace,
    isTemporaryDeveloper,
    isSuperAdmin,
    developerEmail,
    stagingAuthHeaders,
  } = useDeveloperMode();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('upload');
  const [submissions, setSubmissions] = useState<DeveloperSubmission[]>([]);
  const [policyEval, setPolicyEval] = useState<TempDeveloperAccessEvaluation | null>(null);
  const [catalogItems, setCatalogItems] = useState<CatalogMappingItem[]>([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogKind, setCatalogKind] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Upload / Proposal form state
  const [changeType, setChangeType] = useState<SubmissionChangeType>('vocabulary_audio');
  const [selectedMapping, setSelectedMapping] = useState<CatalogMappingItem | null>(null);
  const [targetItemKey, setTargetItemKey] = useState('');
  const [targetSection, setTargetSection] = useState('Words');
  const [targetTopic, setTargetTopic] = useState('Vocabulary');
  const [targetLabel, setTargetLabel] = useState('');
  const [sanskritWordOrText, setSanskritWordOrText] = useState('');
  const [englishMeaning, setEnglishMeaning] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [answerText, setAnswerText] = useState('');
  const [audioId, setAudioId] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [contentCategory, setContentCategory] =
    useState<ProposedContentPayload['category']>('vocabulary');
  const [singularForm, setSingularForm] = useState('');
  const [pluralForm, setPluralForm] = useState('');
  const [iast, setIast] = useState('');
  const [grammarNote, setGrammarNote] = useState('');

  const [selectedDraftIds, setSelectedDraftIds] = useState<Set<string>>(new Set());

  const canMutate = isSuperAdmin || Boolean(policyEval?.isActive);

  const loadWorkspaceData = useCallback(async () => {
    if (!showStagingWorkspace) return;
    setLoading(true);
    try {
      const headers = stagingAuthHeaders();
      const [subRes, catRes] = await Promise.all([
        fetch('/api/dev-staging/my-submissions', { cache: 'no-store', headers }),
        fetch('/api/dev-staging/catalog-mappings?limit=350', { cache: 'no-store', headers }),
      ]);

      if (subRes.ok) {
        const subData = (await subRes.json()) as {
          submissions?: DeveloperSubmission[];
          policyEvaluation?: TempDeveloperAccessEvaluation;
        };
        setSubmissions(Array.isArray(subData.submissions) ? subData.submissions : []);
        if (subData.policyEvaluation) setPolicyEval(subData.policyEvaluation);
      }

      if (catRes.ok) {
        const catData = (await catRes.json()) as { items?: CatalogMappingItem[] };
        setCatalogItems(Array.isArray(catData.items) ? catData.items : []);
      }
    } catch {
      setFeedback({ tone: 'err', text: 'Could not load staging workspace data.' });
    } finally {
      setLoading(false);
    }
  }, [showStagingWorkspace, stagingAuthHeaders]);

  useEffect(() => {
    if (showStagingWorkspace) {
      void loadWorkspaceData();
    }
  }, [showStagingWorkspace, loadWorkspaceData]);

  useEffect(() => {
    if (!selectedFile) {
      setLocalPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setLocalPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const currentTypeOption = useMemo(
    () => CHANGE_TYPE_OPTIONS.find((o) => o.value === changeType) ?? CHANGE_TYPE_OPTIONS[0],
    [changeType],
  );

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return catalogItems.filter((item) => {
      if (catalogKind !== 'all' && item.kind !== catalogKind) return false;
      if (!q) return true;
      return (
        item.sanskritText.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.itemKey.toLowerCase().includes(q) ||
        item.sectionLabel.toLowerCase().includes(q) ||
        item.topicLabel.toLowerCase().includes(q) ||
        (item.englishMeaning?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [catalogItems, catalogSearch, catalogKind]);

  const filteredSubmissions = useMemo(() => {
    if (statusFilter === 'all') return submissions;
    return submissions.filter((s) => s.status === statusFilter);
  }, [submissions, statusFilter]);

  const draftSubmissions = useMemo(
    () => submissions.filter((s) => s.status === 'Draft'),
    [submissions],
  );

  const applyCatalogSelection = (item: CatalogMappingItem) => {
    setSelectedMapping(item);
    setTargetItemKey(item.itemKey);
    setTargetSection(item.sectionLabel);
    setTargetTopic(item.topicLabel);
    setTargetLabel(item.label);
    setSanskritWordOrText(item.sanskritText);
    setEnglishMeaning(item.englishMeaning || '');
    setAudioId(item.audioId || '');
    if (item.kind === 'abhyasa_question') {
      setQuestionText(item.sanskritText);
      if (changeType === 'vocabulary_audio') setChangeType('question_audio');
    } else if (item.kind === 'abhyasa_answer') {
      setAnswerText(item.sanskritText);
      if (changeType === 'vocabulary_audio') setChangeType('answer_audio');
    }
    setActiveTab('upload');
    setFeedback({ tone: 'ok', text: `Selected target "${item.sanskritText}" (${item.itemKey}).` });
  };

  const resetForm = () => {
    setSelectedFile(null);
    setNotes('');
    setSingularForm('');
    setPluralForm('');
    setIast('');
    setGrammarNote('');
  };

  const handleSaveSubmission = async (submitImmediately: boolean) => {
    if (!canMutate) {
      setFeedback({
        tone: 'err',
        text: 'Your Temporary Developer access is currently revoked or expired. Uploads are blocked.',
      });
      return;
    }

    if (!sanskritWordOrText.trim()) {
      setFeedback({ tone: 'err', text: 'Please enter or select the Sanskrit word, question, or text.' });
      return;
    }

    const isContent = Boolean(currentTypeOption.isContent);
    if (!isContent && !selectedFile) {
      setFeedback({ tone: 'err', text: 'Please select an audio, image, or animation file to stage.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      let uploadPayload: {
        originalFilename: string;
        base64Data: string;
        kind?: 'audio' | 'image' | 'animation' | 'video';
      } | null = null;

      if (selectedFile) {
        const base64Data = await fileToBase64(selectedFile);
        const inferredKind: 'audio' | 'image' | 'animation' | 'video' | undefined =
          changeType === 'vocabulary_audio' ||
          changeType === 'question_audio' ||
          changeType === 'answer_audio'
            ? 'audio'
            : changeType === 'animation_asset'
              ? 'animation'
              : changeType === 'image_asset'
                ? 'image'
                : selectedFile.type.startsWith('audio/')
                  ? 'audio'
                  : selectedFile.type.startsWith('video/')
                    ? 'video'
                    : 'image';
        uploadPayload = {
          originalFilename: selectedFile.name,
          base64Data,
          kind: inferredKind,
        };
      }

      const proposedContent: ProposedContentPayload | null = isContent
        ? {
            category: changeType === 'proposed_vocabulary' ? 'vocabulary' : contentCategory,
            title: targetLabel.trim() || sanskritWordOrText.trim(),
            sanskritText: sanskritWordOrText.trim(),
            iast: iast.trim() || undefined,
            englishMeaning: englishMeaning.trim() || targetLabel.trim() || sanskritWordOrText.trim(),
            singularForm: singularForm.trim() || undefined,
            pluralForm: pluralForm.trim() || undefined,
            grammarNote: grammarNote.trim() || undefined,
          }
        : null;

      const res = await fetch('/api/dev-staging/submissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...stagingAuthHeaders(),
        },
        body: JSON.stringify({
          changeType,
          targetItemKey: targetItemKey.trim() || undefined,
          targetSection: targetSection.trim() || 'Words',
          targetTopic: targetTopic.trim() || 'Staging',
          targetLabel: targetLabel.trim() || sanskritWordOrText.trim(),
          sanskritWordOrText: sanskritWordOrText.trim(),
          englishMeaning: englishMeaning.trim() || undefined,
          questionText: questionText.trim() || undefined,
          answerText: answerText.trim() || undefined,
          audioId: audioId.trim() || undefined,
          notes: notes.trim() || undefined,
          upload: uploadPayload,
          proposedContent,
          submitImmediately,
        }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string; submission?: DeveloperSubmission };
      if (!res.ok || !data.ok) {
        setFeedback({ tone: 'err', text: data.error || 'Could not save staged upload.' });
        return;
      }

      resetForm();
      await loadWorkspaceData();
      setActiveTab('submissions');
      setFeedback({
        tone: 'ok',
        text: submitImmediately
          ? 'Uploaded to private staging and submitted for Owner Approval. Nothing goes live until approved and published by the owner.'
          : 'Saved as Draft in your private staging area. Preview it below and submit when ready.',
      });
    } catch {
      setFeedback({ tone: 'err', text: 'Network error while uploading to staging.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitSingleDraft = async (id: string) => {
    if (!canMutate) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev-staging/submissions/${encodeURIComponent(id)}/submit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...stagingAuthHeaders(),
        },
        body: JSON.stringify({ note: 'Submitted from Temporary Developer Staging Studio' }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFeedback({ tone: 'err', text: data.error || 'Could not submit draft.' });
        return;
      }
      await loadWorkspaceData();
      setFeedback({ tone: 'ok', text: 'Submitted for Owner Daily Approval.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitSelectedBatch = async () => {
    if (!canMutate || selectedDraftIds.size === 0) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/dev-staging/submissions/submit-batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...stagingAuthHeaders(),
        },
        body: JSON.stringify({
          submissionIds: Array.from(selectedDraftIds),
          note: 'End-of-day batch submitted for owner review',
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; submitted?: DeveloperSubmission[] };
      if (!res.ok || !data.ok) {
        setFeedback({ tone: 'err', text: data.error || 'Batch submission failed.' });
        return;
      }
      setSelectedDraftIds(new Set());
      await loadWorkspaceData();
      setFeedback({
        tone: 'ok',
        text: `Submitted ${data.submitted?.length ?? 0} staged item(s) as a batch for Owner Approval.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!showStagingWorkspace || (!isTemporaryDeveloper && !isSuperAdmin)) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Temporary Developer Staging Studio"
    >
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 bg-indigo-50/70 dark:bg-indigo-950/40">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-indigo-600 text-white">
                TEMPORARY DEVELOPER
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                Private Staging Studio
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Signed in as <span className="font-bold">{developerEmail}</span> · All uploads stay private in staging until the Owner reviews and publishes them.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadWorkspaceData()}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
              title="Refresh staging data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={closeStagingWorkspace}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
              aria-label="Close Staging Studio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Access Status Banner */}
        {policyEval && !policyEval.isActive && !isSuperAdmin ? (
          <div className="px-4 sm:px-6 py-3 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-200">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <div>
              <span className="font-extrabold uppercase mr-1.5">
                Access {policyEval.reason}:
              </span>
              Further uploads and submissions are blocked. Your previously submitted work remains safely preserved for the owner to review.
            </div>
          </div>
        ) : policyEval?.policy.expiresAt ? (
          <div className="px-4 sm:px-6 py-2 bg-amber-50/80 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>
              Temporary access expires on{' '}
              <strong>{new Date(policyEval.policy.expiresAt).toLocaleString()}</strong>.
            </span>
          </div>
        ) : null}

        {/* Tabs */}
        <div className="px-4 sm:px-6 pt-3 border-b border-slate-200 dark:border-white/10 flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={`px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'upload'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Stage Upload / Proposal
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('submissions')}
            className={`px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'submissions'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            My Staging &amp; Submissions ({submissions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'catalog'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            Existing Content &amp; Mappings ({catalogItems.length})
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {activeTab === 'upload' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Type of Change
                  </label>
                  <select
                    value={changeType}
                    onChange={(e) => setChangeType(e.target.value as SubmissionChangeType)}
                    disabled={!canMutate}
                    className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {CHANGE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {currentTypeOption.helper}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Sanskrit Word / Question / Answer *
                    </label>
                    <input
                      type="text"
                      value={sanskritWordOrText}
                      onChange={(e) => setSanskritWordOrText(e.target.value)}
                      disabled={!canMutate}
                      placeholder="e.g., सरोवरम् or सः कः?"
                      className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-sm font-devanagari text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      English Meaning / Hint
                    </label>
                    <input
                      type="text"
                      value={englishMeaning}
                      onChange={(e) => setEnglishMeaning(e.target.value)}
                      disabled={!canMutate}
                      placeholder="e.g., Lake"
                      className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Mapping Key (from Catalog)
                    </label>
                    <input
                      type="text"
                      value={targetItemKey}
                      onChange={(e) => setTargetItemKey(e.target.value)}
                      disabled={!canMutate}
                      placeholder="Auto or pick from Catalog"
                      className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Section
                    </label>
                    <input
                      type="text"
                      value={targetSection}
                      onChange={(e) => setTargetSection(e.target.value)}
                      disabled={!canMutate}
                      className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Topic / Label
                    </label>
                    <input
                      type="text"
                      value={targetTopic}
                      onChange={(e) => setTargetTopic(e.target.value)}
                      disabled={!canMutate}
                      className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {(changeType === 'question_audio' || changeType === 'answer_audio') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Question Text
                      </label>
                      <input
                        type="text"
                        value={questionText}
                        onChange={(e) => setQuestionText(e.target.value)}
                        disabled={!canMutate}
                        placeholder="Sanskrit question text"
                        className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-xs font-devanagari text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Answer Text
                      </label>
                      <input
                        type="text"
                        value={answerText}
                        onChange={(e) => setAnswerText(e.target.value)}
                        disabled={!canMutate}
                        placeholder="Sanskrit answer text"
                        className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-xs font-devanagari text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {currentTypeOption.isContent && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      <FilePlus2 className="w-4 h-4" />
                      Proposed Vocabulary / Content Details (एकवचनम् &amp; बहुवचनम् only)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Title
                        </label>
                        <input
                          type="text"
                          value={targetLabel}
                          onChange={(e) => setTargetLabel(e.target.value)}
                          disabled={!canMutate}
                          placeholder="e.g., Mountain (पर्वतः)"
                          className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      {changeType === 'proposed_content' && (
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                            Content Category
                          </label>
                          <select
                            value={contentCategory}
                            onChange={(e) =>
                              setContentCategory(
                                e.target.value as ProposedContentPayload['category'],
                              )
                            }
                            disabled={!canMutate}
                            className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-2.5 py-1.5 text-xs"
                          >
                            <option value="vocabulary">Vocabulary</option>
                            <option value="sentence">Sentence</option>
                            <option value="grammar">Grammar Example</option>
                            <option value="verb_form">Verb Form</option>
                            <option value="vachana">Singular / Plural (Vachana)</option>
                            <option value="story">Story</option>
                            <option value="subhashita">Subhashita</option>
                            <option value="shloka">Shloka</option>
                            <option value="instruction">Instruction</option>
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          एकवचनम् (Singular)
                        </label>
                        <input
                          type="text"
                          value={singularForm}
                          onChange={(e) => setSingularForm(e.target.value)}
                          disabled={!canMutate}
                          placeholder="e.g., पर्वतः"
                          className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-2.5 py-1.5 text-xs font-devanagari"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          बहुवचनम् (Plural)
                        </label>
                        <input
                          type="text"
                          value={pluralForm}
                          onChange={(e) => setPluralForm(e.target.value)}
                          disabled={!canMutate}
                          placeholder="e.g., पर्वताः"
                          className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-2.5 py-1.5 text-xs font-devanagari"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          IAST Transliteration
                        </label>
                        <input
                          type="text"
                          value={iast}
                          onChange={(e) => setIast(e.target.value)}
                          disabled={!canMutate}
                          placeholder="e.g., parvataḥ"
                          className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          Grammar / Teaching Note
                        </label>
                        <input
                          type="text"
                          value={grammarNote}
                          onChange={(e) => setGrammarNote(e.target.value)}
                          disabled={!canMutate}
                          placeholder="Optional helpful note"
                          className="w-full rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    {currentTypeOption.isContent
                      ? 'Optional Supporting Audio or Image File'
                      : 'Upload File to Private Staging *'}
                  </label>
                  <input
                    type="file"
                    accept={currentTypeOption.accepts}
                    disabled={!canMutate}
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-slate-700 dark:text-slate-200 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Notes for Owner Review
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={!canMutate}
                    placeholder="Explain pronunciation nuances, animation behavior, or source context..."
                    className="w-full rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!canMutate || submitting}
                    onClick={() => void handleSaveSubmission(false)}
                    className="px-4 py-2.5 rounded-xl border border-indigo-300 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Save as Staging Draft
                  </button>
                  <button
                    type="button"
                    disabled={!canMutate || submitting}
                    onClick={() => void handleSaveSubmission(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Stage &amp; Submit for Owner Approval
                  </button>
                </div>
              </div>

              {/* Right Column: Live Private Staging Preview & Existing Asset Comparison */}
              <div className="lg:col-span-5 space-y-3.5">
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-4 bg-slate-50/80 dark:bg-white/[0.03] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                      Private Staging Preview
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('catalog')}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Pick from Catalog →
                    </button>
                  </div>

                  {selectedFile && localPreviewUrl ? (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
                      </div>
                      {selectedFile.type.startsWith('audio/') ? (
                        <audio controls src={localPreviewUrl} className="w-full h-10" />
                      ) : selectedFile.type.startsWith('video/') ? (
                        <video
                          controls
                          loop
                          muted
                          src={localPreviewUrl}
                          className="w-full max-h-44 rounded-xl bg-black object-contain"
                        />
                      ) : (
                        <img
                          src={localPreviewUrl}
                          alt="Staged preview"
                          className="w-full max-h-44 rounded-xl object-contain bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-300 dark:border-white/15 rounded-xl">
                      Choose a file to test playback or preview here before saving.
                    </div>
                  )}

                  {selectedMapping && (
                    <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
                      <div className="text-[11px] font-extrabold uppercase text-slate-500 dark:text-slate-400">
                        Currently Live Asset ({selectedMapping.itemKey})
                      </div>
                      <div className="text-sm font-bold font-devanagari text-slate-900 dark:text-white">
                        {selectedMapping.sanskritText}
                      </div>
                      {selectedMapping.existingAudioUrl ? (
                        <audio
                          controls
                          src={selectedMapping.existingAudioUrl}
                          className="w-full h-9"
                        />
                      ) : (
                        <div className="text-[11px] text-slate-500">
                          No existing custom/library audio mapped yet.
                        </div>
                      )}
                      {selectedMapping.existingVisualUrl && (
                        <img
                          src={selectedMapping.existingVisualUrl}
                          alt={selectedMapping.label}
                          className="w-full max-h-32 rounded-lg object-contain bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10"
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5 text-[11px] text-indigo-900 dark:text-indigo-200 space-y-1">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Temporary Developer Safety Boundaries
                  </div>
                  <p>
                    You can stage audio, images, animations, and new Sanskrit vocabulary proposals and preview them privately. Existing approved assets, app settings, learner progress, and production publishing remain protected for Owner review.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'submissions' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['all', 'Draft', 'Pending Approval', 'Approved', 'Rejected', 'Published'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                          statusFilter === st
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-[#1B2335] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/15'
                        }`}
                      >
                        {st === 'all' ? 'All' : st}
                      </button>
                    ),
                  )}
                </div>

                {canMutate && draftSubmissions.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDraftIds(
                          selectedDraftIds.size === draftSubmissions.length
                            ? new Set()
                            : new Set(draftSubmissions.map((d) => d.id)),
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
                    >
                      {selectedDraftIds.size === draftSubmissions.length
                        ? 'Clear Selection'
                        : `Select All Drafts (${draftSubmissions.length})`}
                    </button>
                    <button
                      type="button"
                      disabled={selectedDraftIds.size === 0 || submitting}
                      onClick={() => void handleSubmitSelectedBatch()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Submit Selected ({selectedDraftIds.size})
                    </button>
                  </div>
                )}
              </div>

              {filteredSubmissions.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-500 dark:text-slate-400">
                  No staged submissions in this status yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredSubmissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-2xl border border-slate-200 dark:border-white/10 p-4 bg-white dark:bg-[#171F30] space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          {sub.status === 'Draft' && canMutate && (
                            <input
                              type="checkbox"
                              checked={selectedDraftIds.has(sub.id)}
                              onChange={(e) => {
                                const next = new Set(selectedDraftIds);
                                if (e.target.checked) next.add(sub.id);
                                else next.delete(sub.id);
                                setSelectedDraftIds(next);
                              }}
                              className="mt-1 w-4 h-4 accent-indigo-600 cursor-pointer"
                            />
                          )}
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${statusBadgeClass(sub.status)}`}
                              >
                                {sub.status}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500 uppercase">
                                {sub.changeType.replace(/_/g, ' ')}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {new Date(sub.submittedAt || sub.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <div className="text-base font-extrabold font-devanagari text-slate-900 dark:text-white mt-1">
                              {sub.sanskritWordOrText}
                              {sub.englishMeaning ? (
                                <span className="font-sans text-xs font-medium text-slate-500 ml-2">
                                  ({sub.englishMeaning})
                                </span>
                              ) : null}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {sub.targetSection} · {sub.targetTopic} · {sub.targetItemKey}
                            </div>
                          </div>
                        </div>

                        {sub.status === 'Draft' && canMutate && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => void handleSubmitSingleDraft(sub.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Submit for Approval
                          </button>
                        )}
                      </div>

                      {sub.rejectionReason && (
                        <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                          <strong>Owner Feedback:</strong> {sub.rejectionReason}
                        </div>
                      )}

                      {sub.files.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {sub.files.map((f) => (
                            <div
                              key={f.fileId}
                              className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1.5"
                            >
                              <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 truncate">
                                {f.kind === 'audio' ? (
                                  <FileAudio className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                ) : (
                                  <FileImage className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                )}
                                <span className="truncate">{f.originalFilename}</span>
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
                                    className="w-full max-h-32 rounded-lg bg-black object-contain"
                                  />
                                ) : (
                                  <img
                                    src={f.previewUrl}
                                    alt={f.originalFilename}
                                    className="w-full max-h-32 rounded-lg object-contain bg-white dark:bg-slate-900"
                                  />
                                ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'catalog' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search Sanskrit word, Abhyāsa question, answer, or itemKey..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] text-xs sm:text-sm"
                  />
                </div>
                <select
                  value={catalogKind}
                  onChange={(e) => setCatalogKind(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1B2335] px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">All Mappings</option>
                  <option value="vocabulary">Vocabulary Words</option>
                  <option value="abhyasa_question">Abhyāsa Questions</option>
                  <option value="abhyasa_answer">Abhyāsa Answers</option>
                  <option value="cms_content">CMS Content</option>
                  <option value="audio_library">Audio Library</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[54vh] overflow-y-auto pr-1">
                {filteredCatalog.slice(0, 120).map((item) => (
                  <div
                    key={item.itemKey}
                    className="rounded-xl border border-slate-200 dark:border-white/10 p-3 bg-white dark:bg-[#171F30] flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                          {item.kind.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] text-slate-400 truncate max-w-[160px]">
                          {item.sectionLabel}
                        </span>
                      </div>
                      <div className="text-sm font-bold font-devanagari text-slate-900 dark:text-white mt-1">
                        {item.sanskritText}
                      </div>
                      {item.englishMeaning && (
                        <div className="text-xs text-slate-500">{item.englishMeaning}</div>
                      )}
                      <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                        {item.itemKey}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/10">
                      <span className="text-[11px] text-slate-500">
                        Audio: <strong>{item.existingAudioSource === 'none' ? 'Missing' : item.existingAudioSource}</strong>
                      </span>
                      <button
                        type="button"
                        disabled={!canMutate}
                        onClick={() => applyCatalogSelection(item)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Stage Asset for This
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
