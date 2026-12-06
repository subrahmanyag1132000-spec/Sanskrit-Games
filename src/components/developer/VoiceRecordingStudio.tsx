import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  History,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import type { AbhyasaExercise } from '../../../shared/abhyasaTypes';
import type {
  DevSanskritContentItem,
  DevVoiceRecordingAsset,
  ItemAudioSourceMode,
  RecordableItemType,
  RecordingWorkflowStatus,
} from '../../../shared/developerTypes';
import { clearClientTtsCache, speakInstruction, speakSanskrit, stopActiveSpeech } from '../../utils/sound';

interface VoiceRecordingStudioProps {
  authHeaders: () => Record<string, string>;
  exercises: AbhyasaExercise[];
  sanskritContent: DevSanskritContentItem[];
  onRefreshAll?: () => void;
}

interface RecordableSlot {
  itemKey: string;
  section: 1 | 2 | 3 | 4 | 'general';
  topicId?: string;
  topicCode?: string;
  questionId?: string;
  optionIndex?: 0 | 1 | 2 | 3;
  itemType: RecordableItemType;
  label: string;
  badge: string;
  sanskritText: string;
  englishHint?: string;
  language: 'sa' | 'en';
}

type MicPermissionState = 'checking' | 'granted' | 'prompt' | 'denied' | 'unsupported';
type RecorderState = 'idle' | 'recording' | 'paused';

const WORKFLOW_META: Record<
  RecordingWorkflowStatus,
  { label: string; tone: string }
> = {
  not_recorded: {
    label: 'Not Recorded',
    tone: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-white/10',
  },
  recorded: {
    label: 'Recorded',
    tone: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
  },
  pending_review: {
    label: 'Pending Review',
    tone: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  approved: {
    label: 'Approved',
    tone: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
  },
  published: {
    label: 'Published',
    tone: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  },
};

function formatTimer(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      resolve(res);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio data.'));
    reader.readAsDataURL(blob);
  });
}

function pickBestRecorderMime(): string {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore
    }
  }
  return '';
}

export const VoiceRecordingStudio: React.FC<VoiceRecordingStudioProps> = ({
  authHeaders,
  exercises,
  sanskritContent,
  onRefreshAll,
}) => {
  const [recordings, setRecordings] = useState<DevVoiceRecordingAsset[]>([]);
  const [stats, setStats] = useState({
    totalItems: 0,
    recorded: 0,
    pendingReview: 0,
    approved: 0,
    publishedMyVoice: 0,
  });
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Scope Navigation (Sections 1-4 or General Sanskrit Content)
  const [scope, setScope] = useState<'1' | '2' | '3' | '4' | 'general'>('1');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [generalCategory, setGeneralCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | RecordingWorkflowStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemKey, setSelectedItemKey] = useState<string>('');

  // Direct Browser MediaRecorder State
  const [micPermission, setMicPermission] = useState<MicPermissionState>('checking');
  const [recorderState, setRecorderState] = useState<RecorderState>('idle');
  const [recordingSec, setRecordingSec] = useState(0);
  const [draftBlob, setDraftBlob] = useState<Blob | null>(null);
  const [draftPreviewUrl, setDraftPreviewUrl] = useState<string | null>(null);
  const [draftDurationSec, setDraftDurationSec] = useState(0);
  const [recordingNotes, setRecordingNotes] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);

  const loadRecordings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dev/recordings', { headers: authHeaders() });
      if (!res.ok) throw new Error('Failed to load developer voice recordings.');
      const data = await res.json();
      setRecordings(Array.isArray(data.recordings) ? data.recordings : []);
      if (data.stats) setStats(data.stats);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not load recordings.',
      });
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadRecordings();
  }, [loadRecordings]);

  // Check browser microphone & MediaRecorder availability
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicPermission('unsupported');
      return;
    }
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((res) => {
          setMicPermission(
            res.state === 'granted' ? 'granted' : res.state === 'denied' ? 'denied' : 'prompt',
          );
          res.onchange = () => {
            setMicPermission(
              res.state === 'granted' ? 'granted' : res.state === 'denied' ? 'denied' : 'prompt',
            );
          };
        })
        .catch(() => setMicPermission('prompt'));
    } else {
      setMicPermission('prompt');
    }
  }, []);

  // Cleanup recorder streams & object URLs on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (draftPreviewUrl) URL.revokeObjectURL(draftPreviewUrl);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      stopActiveSpeech();
    };
  }, [draftPreviewUrl]);

  const recordingByKey = useMemo(() => {
    const map = new Map<string, DevVoiceRecordingAsset>();
    for (const r of recordings) {
      map.set(r.itemKey, r);
    }
    return map;
  }, [recordings]);

  const topicsInScope = useMemo(() => {
    if (scope === 'general') return [];
    const secNum = Number(scope);
    return exercises
      .filter((e) => e.section === secNum && !e.archived)
      .sort((a, b) => a.number - b.number);
  }, [exercises, scope]);

  // Keep selectedTopicId synced to current section
  useEffect(() => {
    if (scope === 'general') return;
    if (topicsInScope.length > 0 && !topicsInScope.some((t) => t.id === selectedTopicId)) {
      setSelectedTopicId(topicsInScope[0].id);
    }
  }, [scope, topicsInScope, selectedTopicId]);

  // Build strictly separated recordable slots (Question, Instruction, Option 1..4 — NEVER merged!)
  const slots = useMemo<RecordableSlot[]>(() => {
    const list: RecordableSlot[] = [];

    if (scope !== 'general') {
      const topic = topicsInScope.find((t) => t.id === selectedTopicId) ?? topicsInScope[0];
      if (!topic) return [];

      list.push({
        itemKey: `abhyasa:${topic.id}:title`,
        section: topic.section,
        topicId: topic.id,
        topicCode: topic.code,
        itemType: 'topic_title',
        label: `${topic.code} · Topic Title`,
        badge: 'Topic Title',
        sanskritText: topic.titleDevanagari,
        englishHint: topic.titleEnglish,
        language: 'sa',
      });

      for (const q of topic.questions) {
        const qText = (q.audioText || q.questionSentence).trim();
        list.push({
          itemKey: `abhyasa:${topic.id}:q:${q.id}:question`,
          section: topic.section,
          topicId: topic.id,
          topicCode: topic.code,
          questionId: q.id,
          itemType: 'question',
          label: `${topic.code} · Q${q.order} Question`,
          badge: `Q${q.order} Question`,
          sanskritText: qText,
          englishHint: q.questionIast || q.instructionEn,
          language: 'sa',
        });

        if (q.instructionEn?.trim()) {
          list.push({
            itemKey: `abhyasa:${topic.id}:q:${q.id}:instruction`,
            section: topic.section,
            topicId: topic.id,
            topicCode: topic.code,
            questionId: q.id,
            itemType: 'instruction',
            label: `${topic.code} · Q${q.order} Instruction`,
            badge: `Q${q.order} Instruction`,
            sanskritText: q.instructionEn.trim(),
            englishHint: 'English instruction',
            language: 'en',
          });
        }

        q.options.forEach((opt, optIdx) => {
          const letter = String.fromCharCode(65 + optIdx);
          const optText = (opt.audioText || opt.sentence).trim();
          list.push({
            itemKey: `abhyasa:${topic.id}:q:${q.id}:opt:${optIdx}`,
            section: topic.section,
            topicId: topic.id,
            topicCode: topic.code,
            questionId: q.id,
            optionIndex: optIdx as 0 | 1 | 2 | 3,
            itemType: 'answer_option',
            label: `${topic.code} · Q${q.order} Option ${letter}${optIdx === q.correctIndex ? ' (Correct)' : ''}`,
            badge: `Q${q.order} Opt ${letter}`,
            sanskritText: optText,
            englishHint: opt.englishHint || opt.iast,
            language: 'sa',
          });
        });
      }
    } else {
      for (const item of sanskritContent) {
        if (generalCategory !== 'all' && item.category !== generalCategory) continue;
        list.push({
          itemKey: `content:${item.id}`,
          section: item.section ?? 'general',
          itemType: item.category === 'shloka'
            ? 'shloka'
            : item.category === 'subhashita'
              ? 'subhashita'
              : item.category === 'story'
                ? 'story'
                : item.category === 'game_instruction'
                  ? 'game_instruction'
                  : item.category === 'letter'
                    ? 'letter'
                    : item.category === 'sentence'
                      ? 'sentence'
                      : item.category === 'grammar' || item.category === 'verb_form' || item.category === 'vachana'
                        ? 'grammar'
                        : 'vocabulary',
          label: item.title,
          badge: item.category,
          sanskritText: item.sanskritText,
          englishHint: item.englishMeaning,
          language: item.category === 'game_instruction' && !/[\u0900-\u097F]/.test(item.sanskritText) ? 'en' : 'sa',
        });
      }
    }

    return list.filter((slot) => {
      const rec = recordingByKey.get(slot.itemKey);
      const st: RecordingWorkflowStatus = rec?.workflowStatus ?? 'not_recorded';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          slot.sanskritText.toLowerCase().includes(q) ||
          slot.label.toLowerCase().includes(q) ||
          (slot.englishHint?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [scope, topicsInScope, selectedTopicId, sanskritContent, generalCategory, recordingByKey, statusFilter, searchQuery]);

  // Keep selected slot valid
  useEffect(() => {
    if (slots.length > 0 && !slots.some((s) => s.itemKey === selectedItemKey)) {
      setSelectedItemKey(slots[0].itemKey);
    }
  }, [slots, selectedItemKey]);

  const activeSlot = useMemo(
    () => slots.find((s) => s.itemKey === selectedItemKey) ?? slots[0] ?? null,
    [slots, selectedItemKey],
  );
  const activeRecording = activeSlot ? recordingByKey.get(activeSlot.itemKey) ?? null : null;

  const clearDraftTake = useCallback(() => {
    if (draftPreviewUrl) URL.revokeObjectURL(draftPreviewUrl);
    setDraftBlob(null);
    setDraftPreviewUrl(null);
    setDraftDurationSec(0);
    setRecordingSec(0);
  }, [draftPreviewUrl]);

  // Reset unsaved draft when switching items
  useEffect(() => {
    if (recorderState === 'idle') {
      clearDraftTake();
      setConfirmDeleteId(null);
      setShowVersionHistory(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedItemKey]);

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startTimer = () => {
    stopTimer();
    timerRef.current = window.setInterval(() => {
      setRecordingSec((prev) => prev + 1);
    }, 1000);
  };

  const handleStartRecording = async () => {
    setFeedback(null);
    stopActiveSpeech();
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPlayingId(null);
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicPermission('unsupported');
      setFeedback({
        kind: 'err',
        text: 'Direct microphone recording is not supported in this browser. You can upload a pre-recorded audio file below instead.',
      });
      return;
    }

    clearDraftTake();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      setMicPermission('granted');
      mediaStreamRef.current = stream;

      const mimeType = pickBestRecorderMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      const startedAt = Date.now();
      recorder.onstop = () => {
        stopTimer();
        const blobType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: blobType });
        const url = URL.createObjectURL(blob);
        setDraftBlob(blob);
        setDraftPreviewUrl(url);
        setDraftDurationSec(Math.max(0.5, Math.round((Date.now() - startedAt) / 100) / 10));
        setRecorderState('idle');
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setRecordingSec(0);
      setRecorderState('recording');
      startTimer();
    } catch (err) {
      const name = (err as { name?: string })?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicPermission('denied');
        setFeedback({
          kind: 'err',
          text: 'Microphone access was blocked. Allow microphone permission in your browser settings and try again, or upload an audio file.',
        });
      } else {
        setFeedback({
          kind: 'err',
          text: 'Could not access microphone. Check that a microphone is connected and not used by another app.',
        });
      }
    }
  };

  const handlePauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'recording') {
      rec.pause();
      stopTimer();
      setRecorderState('paused');
    }
  };

  const handleResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'paused') {
      rec.resume();
      startTimer();
      setRecorderState('recording');
    }
  };

  const handleStopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && (rec.state === 'recording' || rec.state === 'paused')) {
      rec.stop();
    }
  };

  const handleUploadFileFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({ kind: 'err', text: 'Audio file exceeds 10 MB maximum size.' });
      return;
    }
    clearDraftTake();
    const url = URL.createObjectURL(file);
    setDraftBlob(file);
    setDraftPreviewUrl(url);
    setDraftDurationSec(2);
    setFeedback({ kind: 'ok', text: `Loaded "${file.name}" for preview. Listen and click Save & Assign.` });
  };

  const handleDownloadDraft = () => {
    if (!draftPreviewUrl || !activeSlot) return;
    const ext = draftBlob?.type.includes('ogg')
      ? 'ogg'
      : draftBlob?.type.includes('mp4')
        ? 'm4a'
        : draftBlob?.type.includes('wav')
          ? 'wav'
          : 'webm';
    const a = document.createElement('a');
    a.href = draftPreviewUrl;
    a.download = `${activeSlot.itemKey.replace(/[^a-z0-9_-]/gi, '-')}.${ext}`;
    a.click();
  };

  const handleSaveRecording = async (submitForReview: boolean) => {
    if (!activeSlot || !draftBlob) return;
    setBusyAction('save');
    setFeedback(null);
    try {
      const audioBase64 = await blobToBase64(draftBlob);
      const res = await fetch('/api/dev/recordings/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          itemKey: activeSlot.itemKey,
          section: activeSlot.section,
          topicId: activeSlot.topicId,
          topicCode: activeSlot.topicCode,
          questionId: activeSlot.questionId,
          optionIndex: activeSlot.optionIndex,
          itemType: activeSlot.itemType,
          label: activeSlot.label,
          sanskritText: activeSlot.sanskritText,
          englishHint: activeSlot.englishHint,
          audioBase64,
          durationSec: draftDurationSec || recordingSec || 1,
          notes: recordingNotes.trim() || undefined,
          submitForReview,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save voice recording.');
      clearDraftTake();
      setRecordingNotes('');
      await loadRecordings();
      onRefreshAll?.();
      setFeedback({
        kind: 'ok',
        text: `Saved permanently as v${data.recording?.currentRecording?.version ?? 1} (${submitForReview ? 'Pending Review' : 'Recorded'}). Review and approve before publishing.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to save recording.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePlaySavedRecording = async (recId: string, version?: number) => {
    stopActiveSpeech();
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    const key = `${recId}:${version ?? 'cur'}`;
    if (playingId === key) {
      setPlayingId(null);
      return;
    }
    setPlayingId(key);
    try {
      const url = version
        ? `/api/dev/recordings/${recId}/stream?version=${version}`
        : `/api/dev/recordings/${recId}/stream`;
      const res = await fetch(url, { headers: authHeaders() });
      if (!res.ok) throw new Error('Could not load saved recording.');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const audio = new Audio(objUrl);
      previewAudioRef.current = audio;
      audio.onended = () => {
        URL.revokeObjectURL(objUrl);
        setPlayingId(null);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(objUrl);
        setPlayingId(null);
      };
      await audio.play();
    } catch (err) {
      setPlayingId(null);
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not play saved recording.',
      });
    }
  };

  const handleDownloadSavedRecording = async (recId: string, fallbackName: string, version?: number) => {
    try {
      const url = version
        ? `/api/dev/recordings/${recId}/download?version=${version}`
        : `/api/dev/recordings/${recId}/download`;
      const res = await fetch(url, { headers: authHeaders() });
      if (!res.ok) throw new Error('Download failed.');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fallbackName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not download recording.',
      });
    }
  };

  const handlePlayAiComparison = (slot: RecordableSlot) => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPlayingId(null);
    }
    if (slot.language === 'en') {
      speakInstruction(slot.sanskritText, 'en', undefined, undefined, true);
    } else {
      const kind = /\s|[।॥?!]/.test(slot.sanskritText) ? 'sentence' : 'sanskrit';
      speakSanskrit(slot.sanskritText, undefined, kind, undefined, undefined, true);
    }
  };

  const handleStatusChange = async (recId: string, status: RecordingWorkflowStatus) => {
    setBusyAction(`status:${status}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev/recordings/${recId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update status.');
      clearClientTtsCache();
      await loadRecordings();
      onRefreshAll?.();
      setFeedback({
        kind: 'ok',
        text:
          status === 'published'
            ? 'Recording published live! Learners will now hear your recorded voice for this item.'
            : status === 'approved'
              ? 'Recording approved! You can now publish it or switch this item to "My Recorded Voice".'
              : `Status updated to "${WORKFLOW_META[status].label}".`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Status update failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSwitchSource = async (recId: string, mode: ItemAudioSourceMode) => {
    setBusyAction(`mode:${mode}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev/recordings/${recId}/source-mode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not switch audio source.');
      clearClientTtsCache();
      await loadRecordings();
      onRefreshAll?.();
      setFeedback({
        kind: 'ok',
        text:
          mode === 'my_voice'
            ? 'Switched this item to My Recorded Voice (existing AI audio stays preserved).'
            : 'Switched this item back to Existing Approved AI Voice (Kore). Your recording remains saved.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not switch source.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreVersion = async (recId: string, version: number) => {
    setBusyAction(`restore:${version}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev/recordings/${recId}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ version }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not restore version.');
      clearClientTtsCache();
      await loadRecordings();
      setFeedback({
        kind: 'ok',
        text: `Restored version v${version} for review. Listen and approve to publish.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Restore failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteRecording = async (recId: string) => {
    setBusyAction('delete');
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev/recordings/${recId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete recording.');
      setConfirmDeleteId(null);
      clearClientTtsCache();
      await loadRecordings();
      onRefreshAll?.();
      setFeedback({
        kind: 'ok',
        text: 'Developer recording deleted. Existing approved AI voice (Kore) remains intact.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Delete failed.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact Studio Header & Live Counters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Mic className="w-5 h-5 text-[#007AFF]" />
            Direct Voice Recording Studio
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Record Sanskrit audio directly per Question, Option 1–4, Instruction, or Content Item · Preserves Approved AI (Kore)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold ${
              micPermission === 'granted'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                : micPermission === 'denied' || micPermission === 'unsupported'
                  ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                  : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-white/10'
            }`}
          >
            {micPermission === 'denied' || micPermission === 'unsupported' ? (
              <MicOff className="w-3.5 h-3.5" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
            Mic:{' '}
            {micPermission === 'granted'
              ? 'Ready'
              : micPermission === 'denied'
                ? 'Blocked'
                : micPermission === 'unsupported'
                  ? 'Unavailable'
                  : 'Ask on Record'}
          </span>
          <button
            type="button"
            onClick={() => void loadRecordings()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-white/12 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* 4 Compact Studio KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-3.5">
          <div className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">Recorded Clips</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{stats.totalItems}</div>
        </div>
        <div className="bg-white dark:bg-[#1C1C1E] border border-amber-200 dark:border-amber-800/50 rounded-xl p-3.5">
          <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">Pending Review</div>
          <div className="text-2xl font-black text-amber-900 dark:text-amber-200 mt-0.5">
            {stats.recorded + stats.pendingReview}
          </div>
        </div>
        <div className="bg-white dark:bg-[#1C1C1E] border border-indigo-200 dark:border-indigo-800/50 rounded-xl p-3.5">
          <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">Approved</div>
          <div className="text-2xl font-black text-indigo-900 dark:text-indigo-200 mt-0.5">{stats.approved}</div>
        </div>
        <div className="bg-white dark:bg-[#1C1C1E] border border-emerald-200 dark:border-emerald-800/50 rounded-xl p-3.5">
          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">Live My Voice</div>
          <div className="text-2xl font-black text-emerald-900 dark:text-emerald-200 mt-0.5">
            {stats.publishedMyVoice}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Section / Content Scope Selector & Filters */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: '1', label: 'Section 1' },
              { id: '2', label: 'Section 2' },
              { id: '3', label: 'Section 3' },
              { id: '4', label: 'Section 4' },
              { id: 'general', label: 'Sanskrit Content Library' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                scope === tab.id
                  ? 'bg-[#007AFF] text-white'
                  : 'bg-slate-100 dark:bg-[#2C2C2E] text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {scope !== 'general' ? (
            <select
              value={selectedTopicId}
              onChange={(e) => setSelectedTopicId(e.target.value)}
              aria-label="Select topic"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-900 dark:text-white"
            >
              {topicsInScope.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} · {t.titleDevanagari} ({t.titleEnglish})
                </option>
              ))}
            </select>
          ) : (
            <select
              value={generalCategory}
              onChange={(e) => setGeneralCategory(e.target.value)}
              aria-label="Filter Sanskrit content category"
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-900 dark:text-white"
            >
              <option value="all">All Sanskrit Categories</option>
              <option value="letters">Letters (वर्णमाला)</option>
              <option value="vocabulary">Vocabulary</option>
              <option value="sentences">Sentences</option>
              <option value="grammar">Grammar Rules</option>
              <option value="verb-forms">Verb Forms</option>
              <option value="vachana">Singular / Plural (एकवचनम् / बहुवचनम्)</option>
              <option value="instructions">Instructions</option>
              <option value="explanations">Explanations</option>
              <option value="stories">Stories</option>
              <option value="subhashitas">Subhashitas</option>
              <option value="shlokas">Shlokas</option>
              <option value="game-instructions">Game Instructions</option>
            </select>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | RecordingWorkflowStatus)}
            aria-label="Filter workflow status"
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-bold text-slate-900 dark:text-white"
          >
            <option value="all">All Statuses</option>
            <option value="not_recorded">Not Recorded</option>
            <option value="recorded">Recorded</option>
            <option value="pending_review">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="published">Published</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Sanskrit word or Q#..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-medium text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Main 2-Pane Split: Left Item List + Right Recording Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Itemized List (Strictly Separated Question / Option 1-4 / Instruction) */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-slate-100 dark:border-white/10 flex items-center justify-between text-xs font-bold text-slate-600 dark:text-zinc-300">
            <span>Recordable Items ({slots.length})</span>
            <span className="text-[11px] text-slate-400">Questions &amp; Options Separated</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-white/10 max-h-[540px] overflow-y-auto">
            {slots.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                No items match the current filter.
              </div>
            ) : (
              slots.map((slot) => {
                const rec = recordingByKey.get(slot.itemKey);
                const status: RecordingWorkflowStatus = rec?.workflowStatus ?? 'not_recorded';
                const isSelected = activeSlot?.itemKey === slot.itemKey;
                const isUsingMyVoice = rec?.audioSourceMode === 'my_voice' && status === 'published';

                return (
                  <button
                    key={slot.itemKey}
                    type="button"
                    onClick={() => setSelectedItemKey(slot.itemKey)}
                    className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'bg-sky-50/90 dark:bg-sky-950/40 border-l-2 border-l-[#007AFF]'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                          {slot.badge}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${WORKFLOW_META[status].tone}`}
                        >
                          {WORKFLOW_META[status].label}
                        </span>
                        {isUsingMyVoice && (
                          <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                            • My Voice Live
                          </span>
                        )}
                      </div>
                      <div className="font-devanagari text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5">
                        {slot.sanskritText}
                      </div>
                      {slot.englishHint && (
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          {slot.englishHint}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Item Direct Recorder + Dual-Source Controls + Approval Workflow */}
        <div className="lg:col-span-7 space-y-4">
          {activeSlot ? (
            <>
              {/* Active Item Target Prompt Card */}
              <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-[#007AFF] uppercase tracking-wide">
                      {activeSlot.label}
                    </div>
                    <div className="font-devanagari text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1 leading-snug">
                      {activeSlot.sanskritText}
                    </div>
                    {activeSlot.englishHint && (
                      <div className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
                        {activeSlot.englishHint}
                      </div>
                    )}
                  </div>
                  <span
                    className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border shrink-0 ${
                      WORKFLOW_META[activeRecording?.workflowStatus ?? 'not_recorded'].tone
                    }`}
                  >
                    {WORKFLOW_META[activeRecording?.workflowStatus ?? 'not_recorded'].label}
                  </span>
                </div>

                {/* Live Direct Browser MediaRecorder Deck */}
                <div className="rounded-xl bg-slate-50 dark:bg-[#2C2C2E]/70 border border-slate-200 dark:border-white/10 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          recorderState === 'recording'
                            ? 'bg-rose-500 animate-pulse'
                            : recorderState === 'paused'
                              ? 'bg-amber-500'
                              : 'bg-slate-300 dark:bg-zinc-600'
                        }`}
                      />
                      <span className="text-xs font-extrabold text-slate-700 dark:text-zinc-200">
                        {recorderState === 'recording'
                          ? 'Recording live from microphone...'
                          : recorderState === 'paused'
                            ? 'Recording paused'
                            : draftBlob
                              ? 'New take ready — listen before saving'
                              : 'Ready to record your voice'}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-black text-slate-900 dark:text-white tabular-nums">
                      {formatTimer(recorderState === 'idle' ? draftDurationSec : recordingSec)}
                    </span>
                  </div>

                  {/* Recorder Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    {recorderState === 'idle' && (
                      <button
                        type="button"
                        onClick={() => void handleStartRecording()}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                      >
                        <Mic className="w-4 h-4" />
                        {draftBlob || activeRecording ? 'Record Again' : 'Start Recording'}
                      </button>
                    )}

                    {recorderState === 'recording' && (
                      <>
                        <button
                          type="button"
                          onClick={handlePauseRecording}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
                        >
                          <Pause className="w-4 h-4" />
                          Pause
                        </button>
                        <button
                          type="button"
                          onClick={handleStopRecording}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5" />
                          Stop
                        </button>
                      </>
                    )}

                    {recorderState === 'paused' && (
                      <>
                        <button
                          type="button"
                          onClick={handleResumeRecording}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                        >
                          <Play className="w-4 h-4" />
                          Resume
                        </button>
                        <button
                          type="button"
                          onClick={handleStopRecording}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5" />
                          Stop
                        </button>
                      </>
                    )}

                    {/* Upload pre-recorded clip fallback */}
                    {recorderState === 'idle' && (
                      <>
                        <input
                          ref={fileUploadRef}
                          type="file"
                          accept="audio/webm,audio/wav,audio/mpeg,audio/ogg,audio/mp4,.wav,.webm,.mp3,.ogg,.m4a"
                          onChange={handleUploadFileFallback}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileUploadRef.current?.click()}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] text-slate-700 dark:text-zinc-200 text-xs font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Upload Audio File
                        </button>
                      </>
                    )}

                    {/* Compare Existing Approved AI Voice (Kore) */}
                    <button
                      type="button"
                      onClick={() => handlePlayAiComparison(activeSlot)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-xs font-bold cursor-pointer ml-auto"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Hear Approved AI (Kore)
                    </button>
                  </div>

                  {/* Unsaved Draft Preview & Save Controls */}
                  {draftPreviewUrl && (
                    <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-3">
                      <audio controls src={draftPreviewUrl} className="w-full h-10" />
                      <input
                        type="text"
                        value={recordingNotes}
                        onChange={(e) => setRecordingNotes(e.target.value)}
                        placeholder="Optional pronunciation note for this take..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] text-xs text-slate-900 dark:text-white"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleSaveRecording(false)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {busyAction === 'save' ? 'Saving...' : 'Save & Assign'}
                        </button>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleSaveRecording(true)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          Save for Review
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadDraft}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-[#1C1C1E] text-slate-700 dark:text-zinc-200 text-xs font-bold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download Take
                        </button>
                        <button
                          type="button"
                          onClick={clearDraftTake}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-lg text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Discard Take
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Saved Permanent Recording Controls, Workflow Approval & Per-Item Source Toggle */}
                {activeRecording?.currentRecording ? (
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                          Saved Voice Recording · v{activeRecording.currentRecording.version} (
                          {activeRecording.currentRecording.format.toUpperCase()} ·{' '}
                          {Math.round(activeRecording.currentRecording.sizeBytes / 1024)} KB)
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Recorded by {activeRecording.currentRecording.recordedBy} on{' '}
                          {new Date(activeRecording.currentRecording.recordedAt).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handlePlaySavedRecording(activeRecording.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold cursor-pointer"
                        >
                          {playingId === `${activeRecording.id}:cur` ? (
                            <Square className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          {playingId === `${activeRecording.id}:cur` ? 'Stop' : 'Play My Voice'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleDownloadSavedRecording(
                              activeRecording.id,
                              activeRecording.currentRecording!.filename,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
                          title="Download saved recording"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {activeRecording.versions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setShowVersionHistory((v) => !v)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            Versions ({activeRecording.versions.length})
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Strict Review -> Approve -> Publish Workflow */}
                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                      <button
                        type="button"
                        disabled={busyAction !== null || activeRecording.workflowStatus === 'approved' || activeRecording.workflowStatus === 'published'}
                        onClick={() => void handleStatusChange(activeRecording.id, 'approved')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {activeRecording.workflowStatus === 'approved' || activeRecording.workflowStatus === 'published'
                          ? 'Approved'
                          : 'Approve Recording'}
                      </button>

                      <button
                        type="button"
                        disabled={
                          busyAction !== null ||
                          (activeRecording.workflowStatus !== 'approved' &&
                            activeRecording.workflowStatus !== 'published')
                        }
                        onClick={() => void handleStatusChange(activeRecording.id, 'published')}
                        title={
                          activeRecording.workflowStatus !== 'approved' &&
                          activeRecording.workflowStatus !== 'published'
                            ? 'Approve recording first before publishing'
                            : 'Publish My Recorded Voice live for this item'
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        Publish Live
                      </button>

                      {confirmDeleteId === activeRecording.id ? (
                        <div className="inline-flex items-center gap-1.5 ml-auto">
                          <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                            Confirm delete?
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteRecording(activeRecording.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                          >
                            Yes, Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 text-xs font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(activeRecording.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold cursor-pointer ml-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Recording
                        </button>
                      )}
                    </div>

                    {/* Per-Item Audio Source Toggle (My Recorded Voice vs Existing Approved AI) */}
                    <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                        Active Learner Audio Source for This Item Only
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={
                            busyAction !== null ||
                            (activeRecording.workflowStatus !== 'approved' &&
                              activeRecording.workflowStatus !== 'published')
                          }
                          onClick={() => void handleSwitchSource(activeRecording.id, 'my_voice')}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-45 ${
                            activeRecording.audioSourceMode === 'my_voice' &&
                            activeRecording.workflowStatus === 'published'
                              ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                              : 'border-slate-200 dark:border-white/10 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <Mic className="w-3.5 h-3.5 text-emerald-600" />
                              My Recorded Voice
                            </span>
                            {activeRecording.audioSourceMode === 'my_voice' &&
                              activeRecording.workflowStatus === 'published' && (
                                <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                                  ACTIVE
                                </span>
                              )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                            Plays your permanent recording directly (zero AI regeneration).
                          </p>
                        </button>

                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => void handleSwitchSource(activeRecording.id, 'ai_approved')}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                            activeRecording.audioSourceMode === 'ai_approved' ||
                            activeRecording.workflowStatus !== 'published'
                              ? 'border-[#007AFF] bg-sky-50/70 dark:bg-sky-950/30'
                              : 'border-slate-200 dark:border-white/10 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <Wand2 className="w-3.5 h-3.5 text-[#007AFF]" />
                              Approved AI Voice (Kore)
                            </span>
                            {(activeRecording.audioSourceMode === 'ai_approved' ||
                              activeRecording.workflowStatus !== 'published') && (
                              <span className="text-[10px] font-black text-[#007AFF]">ACTIVE</span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                            Uses existing permanent Kore recording. Your voice clip stays saved.
                          </p>
                        </button>
                      </div>
                    </div>

                    {/* Version History Panel */}
                    {showVersionHistory && activeRecording.versions.length > 0 && (
                      <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2">
                        <div className="text-xs font-extrabold text-slate-700 dark:text-zinc-300">
                          Recording Version History
                        </div>
                        <div className="space-y-1.5 max-h-44 overflow-y-auto">
                          {activeRecording.versions.map((ver) => {
                            const isCurrent =
                              activeRecording.currentRecording?.version === ver.version;
                            return (
                              <div
                                key={ver.version}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#2C2C2E] text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-extrabold text-slate-900 dark:text-white">
                                    v{ver.version}
                                  </span>{' '}
                                  {isCurrent && (
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                      (Current)
                                    </span>
                                  )}
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                    {new Date(ver.recordedAt).toLocaleString()} ·{' '}
                                    {Math.round(ver.sizeBytes / 1024)} KB
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handlePlaySavedRecording(activeRecording.id, ver.version)
                                    }
                                    className="px-2 py-1 rounded border border-slate-300 dark:border-white/15 font-bold cursor-pointer"
                                  >
                                    Play
                                  </button>
                                  {!isCurrent && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleRestoreVersion(activeRecording.id, ver.version)
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 font-bold cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      Restore
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-4 text-xs text-slate-500 dark:text-zinc-400 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      No custom voice recording saved for this item yet. Learners currently hear ShabdaFun&apos;s
                      existing approved <strong>Kore</strong> AI audio. Click <strong>Start Recording</strong> above
                      to record your own voice for this specific item.
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-zinc-400">
              Select any item on the left to record or manage its voice audio.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
