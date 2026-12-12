import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Film,
  Image as ImageIcon,
  Mic,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Square,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { ContextualMediaKind, ContextualMediaOverride } from '../../../shared/contextualMediaTypes';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import { SANSKRIT_WORDS } from '../../data/sanskritData';
import { getVocabAnimationEntry } from '../../data/vocabAnimationManifest';
import { invalidateCachedVocabAnimation } from '../../utils/vocabAnimationCache';
import { speakInstruction, speakSanskrit } from '../../utils/sound';
import { DeveloperClueStarControls } from './DeveloperClueStarControls';
import { VocabAnimationAuditModal } from './VocabAnimationAuditModal';

interface StagedFileDraft {
  kind: ContextualMediaKind;
  base64Data: string;
  previewUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number;
  source?: 'recorded' | 'uploaded';
}

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;
const MAX_ANIMATION_BYTES = 2 * 1024 * 1024;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

function readFileAsBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const ContextualMediaSheet: React.FC = () => {
  const {
    isDeveloperAuthenticated,
    editTarget,
    closeItemEditor,
    getItemOverride,
    authHeaders,
    handleUnauthorized,
    applyOverrideUpdate,
    openRecycleBin,
    recycleBinCount,
  } = useDeveloperMode();

  const [sheetSection, setSheetSection] = useState<'media' | 'stars'>('media');
  const [visualTab, setVisualTab] = useState<'animation' | 'image' | 'video'>('animation');
  const [draftAnimation, setDraftAnimation] = useState<StagedFileDraft | null>(null);
  const [draftImage, setDraftImage] = useState<StagedFileDraft | null>(null);
  const [draftVideo, setDraftVideo] = useState<StagedFileDraft | null>(null);
  const [draftAudio, setDraftAudio] = useState<StagedFileDraft | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<string>('');
  const [showAuditModal, setShowAuditModal] = useState(false);

  const [showRecorder, setShowRecorder] = useState(false);
  const [recStatus, setRecStatus] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recSeconds, setRecSeconds] = useState(0);

  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const animationInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recSecondsRef = useRef(0);

  const override: ContextualMediaOverride | null = editTarget
    ? getItemOverride(editTarget.itemKey)
    : null;

  const stopAudioPreview = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current = null;
    }
    setIsPlayingAudio(false);
  }, []);

  const cleanupRecorder = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore already stopped recorder
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setRecStatus('idle');
  }, []);

  // Reset local drafts whenever a different learning item is opened
  useEffect(() => {
    stopAudioPreview();
    cleanupRecorder();
    setDraftAnimation((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setDraftImage((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setDraftVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setDraftAudio((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setReassignTargetId('');
    setShowRecorder(false);
    setRecSeconds(0);
    recSecondsRef.current = 0;
    setStatusMessage(null);
    setBusyAction(null);

    if (editTarget) {
      setSheetSection(editTarget.supportsClueStars && editTarget.initialTab === 'stars' ? 'stars' : 'media');
      const current = getItemOverride(editTarget.itemKey);
      const isVocabItem = editTarget.itemKey.startsWith('word:');
      if (current?.activeVisualMode === 'animation' || (isVocabItem && !current?.image && !current?.video)) {
        setVisualTab('animation');
      } else if (current?.activeVisualMode === 'video' || (!current?.image && current?.video)) {
        setVisualTab('video');
      } else {
        setVisualTab('image');
      }
    }
  }, [editTarget?.itemKey, editTarget?.initialTab, editTarget?.supportsClueStars]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup object URLs & active mic stream on unmount
  useEffect(() => {
    return () => {
      stopAudioPreview();
      cleanupRecorder();
    };
  }, [stopAudioPreview, cleanupRecorder]);

  if (!isDeveloperAuthenticated || !editTarget) return null;

  const supportsVisual = editTarget.supportsVisual !== false;
  const supportsAudio = editTarget.supportsAudio !== false;

  const isVocabWordItem = editTarget.itemKey.startsWith('word:');
  const vocabWordId = isVocabWordItem ? editTarget.itemKey.slice(5) : undefined;
  const builtInVocabAnim = vocabWordId ? getVocabAnimationEntry(vocabWordId) : null;

  const hasUnsavedChanges = Boolean(draftAnimation || draftImage || draftVideo || draftAudio);

  // ---- File Upload Staging (does NOT publish until Save Changes is clicked) ----
  const handleSelectVisualFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'animation' | 'image' | 'video',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    const maxBytes =
      kind === 'animation'
        ? MAX_ANIMATION_BYTES
        : kind === 'image'
          ? MAX_IMAGE_BYTES
          : MAX_VIDEO_BYTES;
    if (file.size > maxBytes) {
      setStatusMessage({
        type: 'err',
        text:
          kind === 'animation'
            ? 'Animation is larger than 2 MB. Please compress to animated WebP, SVG, or short WebM.'
            : kind === 'image'
              ? 'Image is larger than 12 MB. Please choose a smaller file.'
              : 'Video is larger than 40 MB. Please choose a smaller file.',
      });
      return;
    }

    try {
      const base64Data = await readFileAsBase64(file);
      const previewUrl = URL.createObjectURL(file);
      const nextDraft: StagedFileDraft = {
        kind,
        base64Data,
        previewUrl,
        fileName: file.name,
        mimeType:
          file.type ||
          (kind === 'animation' ? 'image/webp' : kind === 'image' ? 'image/png' : 'video/mp4'),
        sizeBytes: file.size,
        source: 'uploaded',
      };
      if (kind === 'animation') {
        if (draftAnimation) URL.revokeObjectURL(draftAnimation.previewUrl);
        setDraftAnimation(nextDraft);
        setVisualTab('animation');
      } else if (kind === 'image') {
        if (draftImage) URL.revokeObjectURL(draftImage.previewUrl);
        setDraftImage(nextDraft);
        setVisualTab('image');
      } else {
        if (draftVideo) URL.revokeObjectURL(draftVideo.previewUrl);
        setDraftVideo(nextDraft);
        setVisualTab('video');
      }
      setStatusMessage({
        type: 'ok',
        text: `${kind === 'animation' ? 'Animation' : kind === 'image' ? 'Image' : 'Video'} ready to preview (${(file.size / 1024).toFixed(1)} KB). Click Save Changes to publish.`,
      });
    } catch {
      setStatusMessage({ type: 'err', text: 'Could not read the selected file.' });
    }
  };

  const handleSelectAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    if (file.size > MAX_AUDIO_BYTES) {
      setStatusMessage({ type: 'err', text: 'Audio file exceeds 10 MB limit.' });
      return;
    }

    try {
      const base64Data = await readFileAsBase64(file);
      const previewUrl = URL.createObjectURL(file);
      if (draftAudio) URL.revokeObjectURL(draftAudio.previewUrl);
      setDraftAudio({
        kind: 'audio',
        base64Data,
        previewUrl,
        fileName: file.name,
        mimeType: file.type || 'audio/mpeg',
        sizeBytes: file.size,
        source: 'uploaded',
      });
      setShowRecorder(false);
      setStatusMessage({
        type: 'ok',
        text: 'Audio file loaded for preview. Click Save Changes to publish.',
      });
    } catch {
      setStatusMessage({ type: 'err', text: 'Could not read the selected audio file.' });
    }
  };

  // ---- Direct Microphone Recording (Start / Pause / Resume / Stop) ----
  const startRecording = async () => {
    setStatusMessage(null);
    stopAudioPreview();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatusMessage({
        type: 'err',
        text: 'Microphone recording is not supported in this browser.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];
      recSecondsRef.current = 0;
      setRecSeconds(0);

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const chosenType = preferredTypes.find(
        (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t),
      );
      const recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const mime = recorder.mimeType || chosenType || 'audio/webm';
        const blob = new Blob(recordedChunksRef.current, { type: mime });
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setRecStatus('idle');

        if (blob.size < 128) {
          setStatusMessage({ type: 'err', text: 'Recording was too short. Please try again.' });
          return;
        }

        try {
          const base64Data = await readFileAsBase64(blob);
          const previewUrl = URL.createObjectURL(blob);
          setDraftAudio((prev) => {
            if (prev) URL.revokeObjectURL(prev.previewUrl);
            return {
              kind: 'audio',
              base64Data,
              previewUrl,
              fileName: `recording-${Date.now()}.webm`,
              mimeType: mime,
              sizeBytes: blob.size,
              durationSec: Math.max(1, recSecondsRef.current),
              source: 'recorded',
            };
          });
          setStatusMessage({
            type: 'ok',
            text: 'Voice recorded! Listen to preview, then click Save Changes.',
          });
        } catch {
          setStatusMessage({ type: 'err', text: 'Failed to prepare recorded audio.' });
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setRecStatus('recording');

      timerRef.current = window.setInterval(() => {
        recSecondsRef.current += 1;
        setRecSeconds(recSecondsRef.current);
      }, 1000);
    } catch {
      setStatusMessage({
        type: 'err',
        text: 'Microphone access was denied. Please allow microphone permission.',
      });
    }
  };

  const pauseOrResumeRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setRecStatus('paused');
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    } else if (rec.state === 'paused') {
      rec.resume();
      setRecStatus('recording');
      timerRef.current = window.setInterval(() => {
        recSecondsRef.current += 1;
        setRecSeconds(recSecondsRef.current);
      }, 1000);
    }
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  // ---- Audio Playback (Draft -> Active Custom -> Approved VEXYL Aryan) ----
  const handlePlayCurrentAudio = async () => {
    if (isPlayingAudio) {
      stopAudioPreview();
      return;
    }
    const directUrl = draftAudio?.previewUrl || override?.audio?.url;
    if (directUrl) {
      try {
        const audio = new Audio(directUrl);
        previewAudioRef.current = audio;
        setIsPlayingAudio(true);
        audio.onended = () => {
          previewAudioRef.current = null;
          setIsPlayingAudio(false);
        };
        audio.onerror = () => {
          previewAudioRef.current = null;
          setIsPlayingAudio(false);
        };
        await audio.play();
      } catch {
        setIsPlayingAudio(false);
      }
      return;
    }

    // Play existing approved VEXYL Aryan voice for this exact item
    const textToSpeak = editTarget.sanskritText || editTarget.itemLabel;
    if (!textToSpeak) return;
    setIsPlayingAudio(true);
    try {
      if (editTarget.language === 'en') {
        speakInstruction(textToSpeak, 'en', `ctx-preview-${editTarget.itemKey}`, editTarget.itemKey);
      } else {
        speakSanskrit(
          textToSpeak,
          editTarget.phoneticHint,
          /\s|[।॥?!]/.test(textToSpeak) ? 'sentence' : 'sanskrit',
          `ctx-preview-${editTarget.itemKey}`,
          editTarget.itemKey,
        );
      }
    } finally {
      window.setTimeout(() => setIsPlayingAudio(false), 1200);
    }
  };

  // ---- Soft Delete (Moves custom asset to 30-day Recycle Bin) ----
  const handleDeleteKind = async (kind: ContextualMediaKind) => {
    setStatusMessage(null);

    // If there is an unsaved staged draft for this slot, discard draft first
    if (kind === 'animation' && draftAnimation) {
      URL.revokeObjectURL(draftAnimation.previewUrl);
      setDraftAnimation(null);
      setStatusMessage({ type: 'ok', text: 'Cleared unsaved animation preview.' });
      return;
    }
    if (kind === 'image' && draftImage) {
      URL.revokeObjectURL(draftImage.previewUrl);
      setDraftImage(null);
      setStatusMessage({ type: 'ok', text: 'Cleared unsaved image preview.' });
      return;
    }
    if (kind === 'video' && draftVideo) {
      URL.revokeObjectURL(draftVideo.previewUrl);
      setDraftVideo(null);
      setStatusMessage({ type: 'ok', text: 'Cleared unsaved video preview.' });
      return;
    }
    if (kind === 'audio' && draftAudio) {
      stopAudioPreview();
      URL.revokeObjectURL(draftAudio.previewUrl);
      setDraftAudio(null);
      setStatusMessage({ type: 'ok', text: 'Cleared unsaved audio recording.' });
      return;
    }

    const hasSaved =
      kind === 'animation'
        ? Boolean(override?.animation)
        : kind === 'image'
          ? Boolean(override?.image)
          : kind === 'video'
            ? Boolean(override?.video)
            : Boolean(override?.audio);

    if (!hasSaved) {
      setStatusMessage({
        type: 'err',
        text:
          kind === 'audio'
            ? 'This item is using the approved default Aryan (VEXYL) recording. Record or upload custom audio first.'
            : `No custom ${kind} is attached to this item.`,
      });
      return;
    }

    setBusyAction(`delete-${kind}`);
    try {
      const res = await fetch('/api/dev/contextual-media/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({
          itemKey: editTarget.itemKey,
          kind,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        override?: ContextualMediaOverride | null;
        recycleBinCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setStatusMessage({ type: 'err', text: data.error || `Failed to delete ${kind}.` });
        return;
      }

      if (kind === 'audio') stopAudioPreview();
      if (kind === 'animation' && override?.animation?.url) {
        await invalidateCachedVocabAnimation(override.animation.url);
      }
      await applyOverrideUpdate(
        editTarget.itemKey,
        data.override ?? null,
        data.recycleBinCount,
      );
      setStatusMessage({
        type: 'ok',
        text: `Moved ${kind} to Recycle Bin (recoverable for 30 days).`,
      });
    } catch {
      setStatusMessage({ type: 'err', text: 'Network error while moving file to Recycle Bin.' });
    } finally {
      setBusyAction(null);
    }
  };

  // ---- Reassign Custom Animation to Another Sanskrit Word ----
  const handleReassignAnimation = async () => {
    if (!reassignTargetId || !override?.animation) return;
    const destWord = SANSKRIT_WORDS.find((w) => w.id === reassignTargetId);
    if (!destWord) return;

    setBusyAction('reassign');
    setStatusMessage(null);
    try {
      const res = await fetch('/api/dev/contextual-media/reassign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({
          fromItemKey: editTarget.itemKey,
          toItemKey: `word:${destWord.id}`,
          toSectionLabel: 'Words',
          toTopicLabel: destWord.category,
          toItemLabel: `${destWord.devanagari} — ${destWord.english}`,
          toSanskritText: destWord.devanagari,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        fromOverride?: ContextualMediaOverride | null;
        toOverride?: ContextualMediaOverride;
        recycleBinCount?: number;
        error?: string;
      };
      if (!res.ok || !data.toOverride) {
        setStatusMessage({ type: 'err', text: data.error || 'Could not reassign animation.' });
        return;
      }
      await applyOverrideUpdate(editTarget.itemKey, data.fromOverride ?? null, data.recycleBinCount);
      await applyOverrideUpdate(`word:${destWord.id}`, data.toOverride, data.recycleBinCount);
      setReassignTargetId('');
      setStatusMessage({
        type: 'ok',
        text: `Reassigned animation to ${destWord.devanagari} (${destWord.english}).`,
      });
    } catch {
      setStatusMessage({ type: 'err', text: 'Network error while reassigning animation.' });
    } finally {
      setBusyAction(null);
    }
  };

  // ---- Switch Active Published Visual Mode (Animation vs Image vs Video) ----
  const handleSelectVisualTab = async (tab: 'animation' | 'image' | 'video') => {
    setVisualTab(tab);
    if (!override) return;
    if (tab === 'animation' && override.animation && override.activeVisualMode !== 'animation') {
      await switchSavedVisualMode('animation');
    } else if (tab === 'animation' && !override.animation && override.activeVisualMode !== 'default') {
      await switchSavedVisualMode('default');
    } else if (tab === 'image' && override.image && override.activeVisualMode !== 'image') {
      await switchSavedVisualMode('image');
    } else if (tab === 'video' && override.video && override.activeVisualMode !== 'video') {
      await switchSavedVisualMode('video');
    }
  };

  const switchSavedVisualMode = async (mode: 'animation' | 'image' | 'video' | 'default') => {
    try {
      const res = await fetch('/api/dev/contextual-media/visual-mode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({ itemKey: editTarget.itemKey, mode }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { override?: ContextualMediaOverride };
        if (data.override) {
          await applyOverrideUpdate(editTarget.itemKey, data.override);
        }
      }
    } catch {
      // Non-fatal
    }
  };

  // ---- Save & Publish All Staged Drafts Permanently ----
  const handleSaveChanges = async () => {
    const queue: StagedFileDraft[] = [];
    if (draftAnimation) queue.push(draftAnimation);
    if (draftImage) queue.push(draftImage);
    if (draftVideo) queue.push(draftVideo);
    if (draftAudio) queue.push(draftAudio);

    if (queue.length === 0) {
      closeItemEditor();
      return;
    }

    setBusyAction('save');
    setStatusMessage(null);

    try {
      let latestOverride: ContextualMediaOverride | null = override;
      let latestBinCount: number | undefined;

      for (const draft of queue) {
        const res = await fetch('/api/dev/contextual-media/save', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
          },
          body: JSON.stringify({
            itemKey: editTarget.itemKey,
            kind: draft.kind,
            base64Data: draft.base64Data,
            sectionLabel: editTarget.sectionLabel,
            topicLabel: editTarget.topicLabel,
            itemLabel: editTarget.itemLabel,
            sanskritText: editTarget.sanskritText,
            altText: editTarget.itemLabel,
            durationSec: draft.durationSec,
            source: draft.source,
            abhyasaBinding: editTarget.abhyasaBinding,
          }),
        });

        if (res.status === 401 || res.status === 403) {
          handleUnauthorized();
          return;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          override?: ContextualMediaOverride;
          recycleBinCount?: number;
          error?: string;
        };
        if (!res.ok || !data.override) {
          setStatusMessage({
            type: 'err',
            text: data.error || `Could not save ${draft.kind}. Existing file was kept untouched.`,
          });
          return;
        }
        latestOverride = data.override;
        latestBinCount = data.recycleBinCount;
      }

      // Clear staged previews after permanent server confirmation
      if (draftAnimation) {
        if (override?.animation?.url) {
          await invalidateCachedVocabAnimation(override.animation.url);
        }
        URL.revokeObjectURL(draftAnimation.previewUrl);
        setDraftAnimation(null);
      }
      if (draftImage) {
        URL.revokeObjectURL(draftImage.previewUrl);
        setDraftImage(null);
      }
      if (draftVideo) {
        URL.revokeObjectURL(draftVideo.previewUrl);
        setDraftVideo(null);
      }
      if (draftAudio) {
        stopAudioPreview();
        URL.revokeObjectURL(draftAudio.previewUrl);
        setDraftAudio(null);
      }
      setShowRecorder(false);

      await applyOverrideUpdate(editTarget.itemKey, latestOverride, latestBinCount);
      setStatusMessage({
        type: 'ok',
        text: 'Saved and published! Learners see this update immediately.',
      });
    } catch {
      setStatusMessage({
        type: 'err',
        text: 'Network error while saving. No existing files were overwritten.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  // Compute active visual preview to display in the top card
  const activeVisualPreview =
    visualTab === 'animation'
      ? draftAnimation
        ? {
            type:
              draftAnimation.mimeType === 'video/webm' || draftAnimation.mimeType === 'video/mp4'
                ? ('video' as const)
                : ('animation' as const),
            url: draftAnimation.previewUrl,
            isDraft: true,
          }
        : override?.animation
          ? {
              type:
                override.animation.mimeType === 'video/webm' ||
                override.animation.mimeType === 'video/mp4'
                  ? ('video' as const)
                  : ('animation' as const),
              url: override.animation.url,
              isDraft: false,
            }
          : builtInVocabAnim?.assetPath
            ? {
                type: 'animation' as const,
                url: builtInVocabAnim.assetPath,
                isDraft: false,
                isDefault: true,
              }
            : null
      : visualTab === 'video'
        ? draftVideo
          ? { type: 'video' as const, url: draftVideo.previewUrl, isDraft: true }
          : override?.video
            ? { type: 'video' as const, url: override.video.url, isDraft: false }
            : editTarget.defaultVideoUrl
              ? { type: 'video' as const, url: editTarget.defaultVideoUrl, isDraft: false, isDefault: true }
              : null
        : draftImage
          ? { type: 'image' as const, url: draftImage.previewUrl, isDraft: true }
          : override?.image
            ? { type: 'image' as const, url: override.image.url, isDraft: false }
            : editTarget.defaultImageUrl
              ? { type: 'image' as const, url: editTarget.defaultImageUrl, isDraft: false, isDefault: true }
              : null;

  const hasSavedCurrentVisual =
    visualTab === 'animation'
      ? Boolean(override?.animation)
      : visualTab === 'image'
        ? Boolean(override?.image)
        : Boolean(override?.video);
  const hasDraftCurrentVisual =
    visualTab === 'animation'
      ? Boolean(draftAnimation)
      : visualTab === 'image'
        ? Boolean(draftImage)
        : Boolean(draftVideo);

  const audioStatusLabel = draftAudio
    ? draftAudio.source === 'recorded'
      ? `New voice recording (${formatSeconds(draftAudio.durationSec || 1)})`
      : `Uploaded: ${draftAudio.fileName}`
    : override?.audio
      ? override.audio.source === 'recorded'
        ? 'My recorded voice'
        : 'Uploaded custom audio'
      : 'Existing approved recording';

  const triggerVisualUpload = () => {
    if (visualTab === 'animation') {
      animationInputRef.current?.click();
    } else if (visualTab === 'image') {
      imageInputRef.current?.click();
    } else {
      videoInputRef.current?.click();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit media for ${editTarget.itemLabel}`}
      onClick={closeItemEditor}
    >
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-white border border-slate-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Hidden file inputs */}
        <input
          ref={animationInputRef}
          type="file"
          accept="image/webp,image/svg+xml,image/gif,video/webm,video/mp4,.webp,.svg,.gif,.webm,.mp4"
          className="hidden"
          onChange={(e) => void handleSelectVisualFile(e, 'animation')}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => void handleSelectVisualFile(e, 'image')}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm"
          className="hidden"
          onChange={(e) => void handleSelectVisualFile(e, 'video')}
        />
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/mpeg,audio/wav,audio/webm,audio/ogg,audio/mp4,.mp3,.wav,.webm,.ogg,.m4a"
          className="hidden"
          onChange={(e) => void handleSelectAudioFile(e)}
        />

        {/* Compact Top Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 bg-amber-50/60">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-amber-800/80 truncate">
              {editTarget.sectionLabel} · {editTarget.topicLabel}
            </div>
            <h3 className="text-base font-extrabold text-slate-900 truncate">
              {editTarget.sanskritText || editTarget.itemLabel}
            </h3>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isVocabWordItem && (
              <button
                type="button"
                onClick={() => setShowAuditModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-teal-300 text-xs font-bold text-teal-800 transition-colors cursor-pointer"
                title="Audit all vocabulary animations"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Audit</span>
              </button>
            )}
            <button
              type="button"
              onClick={openRecycleBin}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-amber-300 text-xs font-bold text-slate-700 hover:text-amber-800 transition-colors"
              title="Open 30-day Recycle Bin"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Bin{recycleBinCount > 0 ? ` (${recycleBinCount})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={closeItemEditor}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white transition-colors"
              aria-label="Close media editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Contextual Section Switcher for Manduka's Pond Clues (Developer-Only) */}
        {editTarget.supportsClueStars && (
          <div className="px-4 pt-3">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setSheetSection('media')}
                className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  sheetSection === 'media'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Media &amp; Audio
              </button>
              <button
                type="button"
                onClick={() => setSheetSection('stars')}
                className={`inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  sheetSection === 'stars'
                    ? 'bg-white text-amber-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                Clue Stars &amp; Learners
              </button>
            </div>
          </div>
        )}

        <div className="p-4 space-y-4">
          {editTarget.supportsClueStars && sheetSection === 'stars' ? (
            <>
              <DeveloperClueStarControls editTarget={editTarget} />
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={closeItemEditor}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </>
          ) : (
          <>
          {/* 1. VISUAL MEDIA SECTION (Animation / Image / Video) */}
          {supportsVisual && (
            <div className="space-y-3">
              {/* Preview Frame */}
              <div className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                {activeVisualPreview?.type === 'animation' ? (
                  <img
                    src={activeVisualPreview.url}
                    alt={editTarget.itemLabel}
                    className="w-full h-full object-contain p-3"
                  />
                ) : activeVisualPreview?.type === 'image' ? (
                  <img
                    src={activeVisualPreview.url}
                    alt={editTarget.itemLabel}
                    className="w-full h-full object-cover"
                  />
                ) : activeVisualPreview?.type === 'video' ? (
                  <video
                    src={activeVisualPreview.url}
                    autoPlay
                    loop
                    muted
                    controls
                    playsInline
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 gap-1.5 px-4 text-center">
                    {editTarget.defaultEmoji ? (
                      <span className="text-5xl leading-none">{editTarget.defaultEmoji}</span>
                    ) : visualTab === 'animation' ? (
                      <Sparkles className="w-8 h-8 text-slate-300" />
                    ) : visualTab === 'video' ? (
                      <Film className="w-8 h-8 text-slate-300" />
                    ) : (
                      <ImageIcon className="w-8 h-8 text-slate-300" />
                    )}
                    <span className="text-xs font-semibold text-slate-500">
                      {visualTab === 'animation'
                        ? 'Static visual fallback — upload WebP/SVG/GIF/WebM animation'
                        : visualTab === 'video'
                          ? 'No custom video uploaded yet'
                          : 'Default built-in artwork'}
                    </span>
                  </div>
                )}

                {activeVisualPreview?.isDraft && (
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-lg bg-amber-600 text-white text-[11px] font-extrabold shadow-xs">
                    Unsaved Preview
                  </span>
                )}
                {!activeVisualPreview?.isDraft &&
                  visualTab === 'animation' &&
                  builtInVocabAnim?.status === 'animated' &&
                  !override?.animation && (
                    <span className="absolute bottom-2 left-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-white/90 text-[11px] font-semibold text-slate-700 truncate border border-slate-200">
                      Built-in ({builtInVocabAnim.gzipBytes} B gz): {builtInVocabAnim.motionSummary}
                    </span>
                  )}
              </div>

              {/* Section title + Animation / Image / Video Toggle */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-sm font-extrabold text-slate-900">Item media</span>
                <div className="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => void handleSelectVisualTab('animation')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      visualTab === 'animation'
                        ? 'bg-white text-teal-800 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Animation
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSelectVisualTab('image')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      visualTab === 'image'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Image
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSelectVisualTab('video')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      visualTab === 'video'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    Video
                  </button>
                </div>
              </div>

              {/* 3-Button Row: Upload · Replace · Delete */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={triggerVisualUpload}
                  disabled={busyAction !== null}
                  className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-slate-700" />
                  <span className="text-xs font-bold">Upload</span>
                </button>
                <button
                  type="button"
                  onClick={triggerVisualUpload}
                  disabled={busyAction !== null}
                  className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Pencil className="w-4 h-4 text-slate-700" />
                  <span className="text-xs font-bold">Replace</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteKind(visualTab)}
                  disabled={busyAction !== null || (!hasSavedCurrentVisual && !hasDraftCurrentVisual)}
                  className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-slate-800 transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="text-xs font-bold">Delete</span>
                </button>
              </div>

              {/* Assign / Reassign Custom Animation to Another Sanskrit Word */}
              {visualTab === 'animation' && override?.animation && (
                <div className="rounded-xl bg-teal-50/70 border border-teal-200/80 p-2.5 space-y-2">
                  <div className="text-[11px] font-extrabold text-teal-900">
                    Reassign this custom animation to another Sanskrit word
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={reassignTargetId}
                      onChange={(e) => setReassignTargetId(e.target.value)}
                      aria-label="Target Sanskrit word for reassignment"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-teal-200 text-xs text-slate-900"
                    >
                      <option value="">Choose Sanskrit word…</option>
                      {SANSKRIT_WORDS.filter((w) => `word:${w.id}` !== editTarget.itemKey).map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.devanagari} — {w.english} ({w.id})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!reassignTargetId || busyAction !== null}
                      onClick={() => void handleReassignAnimation()}
                      className="px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-teal-800 disabled:opacity-45 text-white text-xs font-extrabold shrink-0 cursor-pointer"
                    >
                      Reassign
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {supportsVisual && supportsAudio && <hr className="border-slate-100" />}

          {/* 2. AUDIO SECTION — mirrors reference layout */}
          {supportsAudio && (
            <div className="space-y-3">
              <div className="text-sm font-extrabold text-slate-900">Audio</div>

              {/* Current Recording Status + Inline Listen/Replay */}
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => void handlePlayCurrentAudio()}
                  className="flex items-center gap-2 min-w-0 text-left group"
                >
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isPlayingAudio
                        ? 'bg-amber-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 group-hover:border-amber-400 group-hover:text-amber-700'
                    }`}
                  >
                    {isPlayingAudio ? (
                      <Square className="w-3 h-3 fill-current" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 truncate">
                    {audioStatusLabel}
                  </span>
                </button>

                <span
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold shrink-0 ${
                    draftAudio
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {draftAudio ? 'Unsaved' : 'Saved'}
                </span>
              </div>

              {/* 3-Button Row: Record · Upload · Delete */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!showRecorder) {
                      setShowRecorder(true);
                    } else if (recStatus === 'idle') {
                      void startRecording();
                    }
                  }}
                  disabled={busyAction !== null}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border transition-colors disabled:opacity-50 ${
                    showRecorder || recStatus !== 'idle'
                      ? 'bg-rose-50 border-rose-300 text-rose-700'
                      : 'bg-slate-50 border-slate-200 hover:bg-amber-50 hover:border-amber-300 text-slate-800'
                  }`}
                >
                  <Mic className="w-4 h-4" />
                  <span className="text-xs font-bold">Record</span>
                </button>
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  disabled={busyAction !== null}
                  className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-slate-800 transition-colors disabled:opacity-50"
                >
                  <Upload className="w-4 h-4 text-slate-700" />
                  <span className="text-xs font-bold">Upload</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteKind('audio')}
                  disabled={busyAction !== null || (!override?.audio && !draftAudio)}
                  className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-slate-800 transition-colors disabled:opacity-40"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="text-xs font-bold">Delete</span>
                </button>
              </div>

              {/* Compact Inline Microphone Recorder Bar */}
              {showRecorder && (
                <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          recStatus === 'recording'
                            ? 'bg-rose-600 animate-pulse'
                            : recStatus === 'paused'
                              ? 'bg-amber-500'
                              : 'bg-slate-400'
                        }`}
                      />
                      <span className="text-xs font-extrabold text-slate-800">
                        {recStatus === 'recording'
                          ? 'Recording microphone…'
                          : recStatus === 'paused'
                            ? 'Paused'
                            : draftAudio?.source === 'recorded'
                              ? 'Recording captured'
                              : 'Ready to record'}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-700">
                      {formatSeconds(recSeconds)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {recStatus === 'idle' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void startRecording()}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold transition-colors"
                        >
                          {draftAudio?.source === 'recorded' ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" />
                              Re-record
                            </>
                          ) : (
                            <>
                              <Mic className="w-3.5 h-3.5" />
                              Start Recording
                            </>
                          )}
                        </button>
                        {draftAudio?.source === 'recorded' && (
                          <button
                            type="button"
                            onClick={() => void handlePlayCurrentAudio()}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white border border-slate-200 hover:border-amber-400 text-slate-800 text-xs font-bold"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Replay
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={pauseOrResumeRecording}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold"
                        >
                          {recStatus === 'recording' ? (
                            <>
                              <Pause className="w-3.5 h-3.5" />
                              Pause
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5" />
                              Resume
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={stopRecording}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          Stop
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Feedback Banner */}
          {statusMessage && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
                statusMessage.type === 'ok'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border border-rose-200 text-rose-700'
              }`}
            >
              {statusMessage.type === 'ok' ? <Check className="w-4 h-4 shrink-0" /> : null}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Footer Save & Publish Actions */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={closeItemEditor}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              {hasUnsavedChanges ? 'Discard Draft' : 'Done'}
            </button>
            <button
              type="button"
              onClick={() => void handleSaveChanges()}
              disabled={busyAction !== null || !hasUnsavedChanges}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-extrabold shadow-xs transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              {busyAction === 'save' ? 'Saving & Publishing…' : 'Save Changes'}
            </button>
          </div>
          </>
          )}
        </div>
      </div>
      <VocabAnimationAuditModal
        open={showAuditModal}
        onClose={() => setShowAuditModal(false)}
      />
    </div>
  );
};
