import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Coins,
  Mic,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Star,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { PRONUNCIATION_STUDIO_STRICT_SCORING } from '../utils/featureFlags';
import { SANSKRIT_WORDS, type SanskritWord } from '../data/sanskritData';
import { getWordSemanticTopic } from '../utils/quizOptions';
import {
  playNextWordFrogCroak,
  playPop,
  speakCompanionFeedback,
  stopActiveSpeech,
} from '../utils/sound';
import { convertBlobTo16kWav } from '../utils/wavRecorder';
import {
  buildSanskritPhoneticBlueprint,
  type PronunciationAssessmentResult,
} from '../../shared/sanskritPhonetics';
import { AudioSpeakerButton } from './AudioSpeakerButton';
import { QUESTION_STAGE_TRANSITION } from '../utils/motionTokens';
import { FrogCompanionBanner, type CompanionMood } from './FrogCompanionBanner';
import type { FrogFeedbackEmotion } from '../../shared/frogFeedbackEngine';
import { WordVisual } from './WordVisual';
import { MINI_TILE_SPRING } from './ArcadeTileElements';
import { DeveloperEditTrigger } from './developer/DeveloperEditTrigger';
import { InlineWordSuggestions } from './InlineWordSuggestions';

interface PronunciationStudioViewProps {
  initialWordId?: string | null;
  practicedWordIds: string[];
  onPronunciationSuccess: (word: SanskritWord, score: number, isFirstTime: boolean) => void;
  onPronunciationAttempt: () => void;
  onPronunciationResult?: (word: SanskritWord, result: PronunciationAssessmentResult) => void;
  onBackHome: () => void;
}

type StudioFilter =
  | 'starter'
  | 'fruits'
  | 'animals'
  | 'colors'
  | 'numbers'
  | 'plural'
  | 'all';

const STARTER_FAVORITE_IDS = [
  'gaja',
  'surya',
  'kamala',
  'mayura',
  'chandra',
  'amra',
  'namaste',
  'dipa',
  'hamsa',
  'nadi',
  'pustaka',
  'mitra',
  'simha',
  'shuka',
  'vriksha',
  'phala',
];

function chooseRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read microphone recording.'));
    reader.readAsDataURL(blob);
  });
}

function getDimensionSummaryBadges(result: PronunciationAssessmentResult): Array<{
  label: string;
  status: 'correct' | 'needs_work' | 'incorrect';
}> {
  const badges: Array<{ label: string; status: 'correct' | 'needs_work' | 'incorrect' }> = [];
  const d = result.dimensions;
  if (!d) return badges;

  const pushIfApplicable = (label: string, dim?: { applicable: boolean; status: string }) => {
    if (!dim || !dim.applicable || dim.status === 'not_applicable') return;
    badges.push({
      label,
      status:
        dim.status === 'correct'
          ? 'correct'
          : dim.status === 'needs_work'
            ? 'needs_work'
            : 'incorrect',
    });
  };

  pushIfApplicable('Consonants', d.consonantArticulation);
  pushIfApplicable('Vowel Length', d.vowelLength);
  pushIfApplicable('Visarga (ः)', d.visargaPronunciation);
  pushIfApplicable('Anusvāra (ं)', d.anusvaraPronunciation);
  pushIfApplicable('Conjuncts', d.conjunctConsonants);
  pushIfApplicable('Syllable Timing', d.syllableBoundaries);

  return badges;
}

export const PronunciationStudioView: React.FC<PronunciationStudioViewProps> = ({
  initialWordId,
  practicedWordIds,
  onPronunciationSuccess,
  onPronunciationAttempt,
  onPronunciationResult,
  onBackHome,
}) => {
  const [filter, setFilter] = useState<StudioFilter>(() => (initialWordId ? 'all' : 'starter'));
  const [selectedWordId, setSelectedWordId] = useState<string>(() => initialWordId || 'gaja');
  const [wordSearchQuery, setWordSearchQuery] = useState('');

  const [isRecording, setIsRecording] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<PronunciationAssessmentResult | null>(null);
  const [lastRecordingUrl, setLastRecordingUrl] = useState<string | null>(null);
  const [isReplayingSelf, setIsReplayingSelf] = useState(false);

  const simpleMode = !PRONUNCIATION_STUDIO_STRICT_SCORING;
  const [simpleSavedWordId, setSimpleSavedWordId] = useState<string | null>(null);
  const [simpleDoneCount, setSimpleDoneCount] = useState(0);

  const [companionMood, setCompanionMood] = useState<CompanionMood>('idle');
  const [companionEmotion, setCompanionEmotion] = useState<FrogFeedbackEmotion | undefined>(undefined);
  const [companionMessage, setCompanionMessage] = useState(() =>
    simpleMode
      ? 'Tap Listen First, then record your voice and play it back!'
      : 'Tap Listen First to hear the Sanskrit word, then press Speak Into Mic!',
  );
  const [companionSubtext, setCompanionSubtext] = useState(() =>
    simpleMode
      ? 'Practice at your own pace — compare your voice with the teacher audio anytime.'
      : 'Manduka listens to vowel length, visarga breath, and crisp Sanskrit syllables.',
  );
  const [reactionKey, setReactionKey] = useState(0);
  const [mouthOpen, setMouthOpen] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const selfAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastRecordingUrlRef = useRef<string | null>(null);

  const revokeLastRecording = useCallback(() => {
    if (selfAudioRef.current) {
      selfAudioRef.current.pause();
      selfAudioRef.current = null;
    }
    setIsReplayingSelf(false);
    if (lastRecordingUrlRef.current) {
      URL.revokeObjectURL(lastRecordingUrlRef.current);
      lastRecordingUrlRef.current = null;
    }
    setLastRecordingUrl(null);
  }, []);

  useEffect(() => {
    if (initialWordId) {
      setFilter('all');
      setSelectedWordId(initialWordId);
      setResult(null);
      setErrorMessage(null);
      setSimpleSavedWordId(null);
      revokeLastRecording();
    }
  }, [initialWordId, revokeLastRecording]);

  const cleanupRecordingResources = useCallback(() => {
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupRecordingResources();
      revokeLastRecording();
    };
  }, [cleanupRecordingResources, revokeLastRecording]);

  const filteredWords = useMemo<SanskritWord[]>(() => {
    switch (filter) {
      case 'starter': {
        const map = new Map(SANSKRIT_WORDS.map((w) => [w.id, w]));
        const list = STARTER_FAVORITE_IDS.map((id) => map.get(id)).filter(
          (w): w is SanskritWord => Boolean(w),
        );
        return list.length > 0 ? list : SANSKRIT_WORDS.slice(0, 20);
      }
      case 'fruits':
        return SANSKRIT_WORDS.filter((w) => getWordSemanticTopic(w) === 'fruits');
      case 'animals':
        return SANSKRIT_WORDS.filter(
          (w) =>
            getWordSemanticTopic(w) === 'land_animals' || getWordSemanticTopic(w) === 'birds',
        ).slice(0, 36);
      case 'colors':
        return SANSKRIT_WORDS.filter((w) => getWordSemanticTopic(w) === 'colors');
      case 'numbers':
        return SANSKRIT_WORDS.filter((w) => getWordSemanticTopic(w) === 'numbers_small');
      case 'plural':
        return SANSKRIT_WORDS.filter((w) => w.vachana === 'bahuvachana');
      case 'all':
      default:
        return SANSKRIT_WORDS;
    }
  }, [filter]);

  const currentIndex = useMemo(() => {
    const idx = filteredWords.findIndex((w) => w.id === selectedWordId);
    return idx >= 0 ? idx : 0;
  }, [filteredWords, selectedWordId]);

  const currentWord = filteredWords[currentIndex] ?? SANSKRIT_WORDS[0];
  const isAlreadyMastered = practicedWordIds.includes(currentWord.id);

  // Accurate Classical Sanskrit Śikṣā blueprint for the current word
  const wordBlueprint = useMemo(
    () => buildSanskritPhoneticBlueprint(currentWord.devanagari, currentWord.iast),
    [currentWord.devanagari, currentWord.iast],
  );

  const selectWordWithHop = useCallback(
    (nextWord: SanskritWord, withCroak = true) => {
      setSelectedWordId(nextWord.id);
      setResult(null);
      setErrorMessage(null);
      setSimpleSavedWordId(null);
      revokeLastRecording();
      const nextBlueprint = buildSanskritPhoneticBlueprint(nextWord.devanagari, nextWord.iast);
      if (withCroak) {
        playNextWordFrogCroak();
        setCompanionMood('hopping');
        setCompanionEmotion(undefined);
        setReactionKey((k) => k + 1);
        setCompanionMessage(`Croak! Croak! Let’s practice ${nextWord.devanagari} (${nextBlueprint.iast})!`);
        setCompanionSubtext(`Meaning: ${nextWord.english} · ${nextBlueprint.summaryCue}`);
      }
    },
    [revokeLastRecording],
  );

  const handlePrevWord = () => {
    if (filteredWords.length <= 1) return;
    const prevIdx = (currentIndex - 1 + filteredWords.length) % filteredWords.length;
    selectWordWithHop(filteredWords[prevIdx]);
  };

  const handleNextWord = () => {
    if (filteredWords.length <= 1) return;
    const nextIdx = (currentIndex + 1) % filteredWords.length;
    selectWordWithHop(filteredWords[nextIdx]);
  };

  const replayLearnerRecording = useCallback(() => {
    if (!lastRecordingUrl) return;
    stopActiveSpeech();
    if (selfAudioRef.current) {
      selfAudioRef.current.pause();
      selfAudioRef.current = null;
    }
    const audio = new Audio(lastRecordingUrl);
    selfAudioRef.current = audio;
    setIsReplayingSelf(true);
    audio.onended = () => setIsReplayingSelf(false);
    audio.onerror = () => setIsReplayingSelf(false);
    void audio.play().catch(() => setIsReplayingSelf(false));
  }, [lastRecordingUrl]);

  const evaluateRecording = useCallback(
    async (rawBlob: Blob, word: SanskritWord) => {
      setIsAnalyzing(true);
      onPronunciationAttempt();

      try {
        // Convert to clean 16 kHz mono PCM WAV for objective acoustic vowel-length & visarga analysis
        const { blob: wavBlob, mimeType } = await convertBlobTo16kWav(rawBlob);

        // Save playable URL so learner can compare their voice with the approved teacher voice
        revokeLastRecording();
        const objectUrl = URL.createObjectURL(wavBlob);
        lastRecordingUrlRef.current = objectUrl;
        setLastRecordingUrl(objectUrl);

        const audioBase64 = await blobToBase64(wavBlob);
        const res = await fetch('/api/pronunciation-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType,
            targetDevanagari: word.devanagari,
            targetIast: word.iast,
            targetEnglish: word.english,
          }),
        });

        const data = (await res.json()) as Partial<PronunciationAssessmentResult> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Unable to assess clearly. Please try again.');
        }

        const evalResult: PronunciationAssessmentResult = {
          assessable: Boolean(data.assessable),
          audioQuality: data.audioQuality ?? 'unclear',
          wordMatched: Boolean(data.wordMatched),
          heardText: data.heardText ?? '',
          phoneticHeard: data.phoneticHeard ?? '',
          transcriptionConfidence:
            typeof data.transcriptionConfidence === 'number' ? data.transcriptionConfidence : 0,
          score: typeof data.score === 'number' ? data.score : 0,
          passed: Boolean(data.assessable && data.passed),
          mastered: Boolean(data.assessable && data.mastered),
          feedback:
            data.feedback ??
            (data.assessable
              ? 'Nice try! Listen carefully and try once more.'
              : 'Unable to assess clearly. Please try again.'),
          tip:
            data.tip ??
            `Tap Listen First to hear ${word.devanagari} (${word.iast}), then try again.`,
          issues: Array.isArray(data.issues) ? data.issues : [],
          dimensions: data.dimensions as PronunciationAssessmentResult['dimensions'],
          syllableAssessments: Array.isArray(data.syllableAssessments)
            ? data.syllableAssessments
            : [],
          acousticSummary:
            data.acousticSummary as PronunciationAssessmentResult['acousticSummary'],
          usedReferenceAudio: Boolean(data.usedReferenceAudio),
          assessmentMode: data.assessmentMode ?? 'unassessable',
        };

        setResult(evalResult);
        setReactionKey((k) => k + 1);

        if (evalResult.assessable) {
          onPronunciationResult?.(word, evalResult);
        }

        if (!evalResult.assessable) {
          setCompanionMood('idle');
          setCompanionEmotion(undefined);
          setCompanionMessage('Unable to assess clearly. Please try again.');
          setCompanionSubtext(evalResult.tip);
        } else if (evalResult.passed && evalResult.mastered) {
          const isFirstTime = !practicedWordIds.includes(word.id);
          const selection = speakCompanionFeedback(
            'correct',
            (state) => setMouthOpen(state.mouthOpen),
            {
              correctAnswerText: word.devanagari,
              correctAnswerItemKey: `word:${word.id}`,
              context: 'learning',
            },
          );
          setCompanionMood('correct');
          setCompanionEmotion(selection.emotion);
          setCompanionMessage(`${selection.spokenLine} (${evalResult.score}% accuracy)`);
          setCompanionSubtext(evalResult.feedback);
          onPronunciationSuccess(word, evalResult.score, isFirstTime);
        } else {
          const selection = speakCompanionFeedback(
            'wrong',
            (state) => setMouthOpen(state.mouthOpen),
            { context: 'learning' },
          );
          setCompanionMood('wrong');
          setCompanionEmotion(selection.emotion);
          setCompanionMessage(`${selection.spokenLine} · ${evalResult.feedback}`);
          setCompanionSubtext(evalResult.tip);
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to assess clearly. Please try again.';
        setErrorMessage(msg);
        setCompanionMood('idle');
        setCompanionEmotion(undefined);
        setCompanionMessage('Unable to assess clearly. Please try again.');
        setCompanionSubtext(msg);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [onPronunciationAttempt, onPronunciationResult, onPronunciationSuccess, practicedWordIds, revokeLastRecording],
  );

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      recorderRef.current.stop();
    }
    setIsRecording(false);
    cleanupRecordingResources();
  }, [cleanupRecordingResources]);

  const startRecording = useCallback(async () => {
    setErrorMessage(null);
    setResult(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMessage(
        'Microphone recording is not supported in this browser. Try Chrome, Edge, or Safari.',
      );
      return;
    }

    stopActiveSpeech();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      // Live microphone volume meter via Web Audio API
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const tickLevel = () => {
          analyser.getByteTimeDomainData(dataArray);
          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const norm = (dataArray[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / dataArray.length);
          setMicLevel(Math.min(1, rms * 4.5));
          rafRef.current = window.requestAnimationFrame(tickLevel);
        };
        rafRef.current = window.requestAnimationFrame(tickLevel);
      }

      const preferredMime = chooseRecorderMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      const activeWordSnapshot = currentWord;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || preferredMime || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];
        cleanupRecordingResources();
        if (audioBlob.size < 400) {
          setErrorMessage('Recording was too short—hold for at least 1 second while speaking.');
          return;
        }
        if (simpleMode) {
          revokeLastRecording();
          const objectUrl = URL.createObjectURL(audioBlob);
          lastRecordingUrlRef.current = objectUrl;
          setLastRecordingUrl(objectUrl);
          setSimpleSavedWordId(activeWordSnapshot.id);
          setSimpleDoneCount((c) => c + 1);
          onPronunciationAttempt();
          const selection = speakCompanionFeedback(
            'correct',
            (state) => setMouthOpen(state.mouthOpen),
            { context: 'learning' },
          );
          setCompanionMood('correct');
          setCompanionEmotion(selection.emotion);
          setReactionKey((k) => k + 1);
          setCompanionMessage('Nice speaking! Tap Play My Voice to listen.');
          setCompanionSubtext('Compare your voice with the teacher audio anytime.');
          return;
        }
        void evaluateRecording(audioBlob, activeWordSnapshot);
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setSimpleSavedWordId(null);
      setCompanionMood('idle');
      setCompanionEmotion(undefined);
      setCompanionMessage(`Listening… Say "${currentWord.devanagari}" (${wordBlueprint.iast}) clearly!`);
      setCompanionSubtext(
        simpleMode
          ? 'Tap Stop & Listen when you finish speaking (auto-stops in 5 seconds).'
          : 'Tap Stop & Check right after you finish speaking (auto-stops in 4.5 seconds).',
      );

      autoStopTimerRef.current = window.setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state === 'recording') {
          recorderRef.current.stop();
          setIsRecording(false);
        }
      }, simpleMode ? 5000 : 4500);
    } catch (err: unknown) {
      cleanupRecordingResources();
      const name = (err as { name?: string })?.name ?? '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMessage(
          'Microphone permission was blocked. Please allow microphone access in your browser address bar and try again.',
        );
      } else if (name === 'NotFoundError') {
        setErrorMessage('No microphone was detected on this device.');
      } else {
        setErrorMessage('Could not start the microphone. Please check your device settings.');
      }
    }
  }, [
    cleanupRecordingResources,
    currentWord,
    evaluateRecording,
    onPronunciationAttempt,
    revokeLastRecording,
    simpleMode,
    wordBlueprint.iast,
  ]);

  const filterTabs: { id: StudioFilter; label: string }[] = [
    { id: 'starter', label: 'Starter Favorites' },
    { id: 'fruits', label: 'Fruits' },
    { id: 'animals', label: 'Animals & Birds' },
    { id: 'colors', label: 'Colors' },
    { id: 'numbers', label: 'Numbers' },
    { id: 'plural', label: 'Plural (बहुवचनम्)' },
    { id: 'all', label: `All (${SANSKRIT_WORDS.length})` },
  ];

  const dimensionBadges = useMemo(
    () => (result && result.assessable ? getDimensionSummaryBadges(result) : []),
    [result],
  );

  return (
    <section className="space-y-4 sm:space-y-6">
      {/* Compact Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-xs sm:text-sm font-bold text-rose-700 dark:text-rose-400">
            Pronunciation Studio <span aria-hidden="true">·</span>{' '}
            {simpleMode
              ? `${simpleDoneCount} practice recording${simpleDoneCount === 1 ? '' : 's'} this session`
              : `${practicedWordIds.length} Sanskrit words spoken accurately`}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-1 leading-relaxed">
            <span lang="sa" className="sf-sanskrit-title">वाक्-अभ्यासः</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl">
            {simpleMode
              ? 'Listen to our Sanskrit teacher, record your own voice right in the browser, and play it back to practice together—no strict scoring!'
              : 'Listen to our studio Sanskrit teacher, speak clearly into your microphone, and get real feedback on vowel length, visarga, and syllables!'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            playPop();
            onBackHome();
          }}
          className="arcade-press bevel-highlight min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-[#212A3E] rounded-xl shadow-[0_3px_0_rgba(148,163,184,0.3)] dark:shadow-[0_3px_0_rgba(0,0,0,0.4)] cursor-pointer self-start md:self-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Arcade
        </button>
      </div>

      {/* Inline Sanskrit Word Quick-Jump Search + Topic Filter Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        <InlineWordSuggestions
          value={wordSearchQuery}
          onChange={setWordSearchQuery}
          onSelectWord={(word) => {
            setFilter('all');
            setWordSearchQuery('');
            selectWordWithHop(word, true);
          }}
          placeholder="Jump to any Sanskrit word to pronounce..."
          ariaLabel="Search Sanskrit word to practice pronunciation"
          className="w-full lg:w-80 shrink-0"
        />
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap p-1.5 bg-[#EFECE4] dark:bg-[#141B29] border border-slate-200/70 dark:border-white/10 rounded-2xl flex-1">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              playPop();
              setFilter(tab.id);
              setResult(null);
              setErrorMessage(null);
              revokeLastRecording();
            }}
            className={`arcade-press min-h-[40px] px-3 py-1.5 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              filter === tab.id
                ? 'bevel-highlight bg-white dark:bg-[#212A3E] text-rose-700 dark:text-rose-300 shadow-[0_2px_0_rgba(225,29,72,0.28)]'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
        </div>
      </div>

      {/* Manduka Frog Companion Feedback */}
      <FrogCompanionBanner
        mood={companionMood}
        emotion={companionEmotion}
        mouthOpen={mouthOpen}
        reactionKey={reactionKey}
        message={companionMessage}
        subtext={companionSubtext}
      />

      {/* Main 3D Pronunciation Practice Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        <div className="bevel-highlight lg:col-span-7 bg-gradient-to-b from-rose-50/52 via-white/50 to-amber-50/46 dark:from-[#261620]/56 dark:via-[#182030]/52 dark:to-[#1E1A18]/50 backdrop-blur-md border-2 border-rose-200/80 dark:border-rose-500/35 rounded-2xl sm:rounded-[28px] p-4 sm:p-6 shadow-[0_5px_0_#E11D48,0_14px_24px_-10px_rgba(225,29,72,0.18)] space-y-4 sm:space-y-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentWord.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={QUESTION_STAGE_TRANSITION}
              className="space-y-4"
            >
              {/* Word Metadata Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <span>
                  {currentWord.category} <span aria-hidden="true">·</span>{' '}
                  {currentWord.vachana === 'bahuvachana' ? 'बहुवचनम्' : 'एकवचनम्'}{' '}
                  <span aria-hidden="true">·</span> {currentIndex + 1}/{filteredWords.length}
                </span>
                <div className="flex items-center gap-2">
                  {isAlreadyMastered && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-extrabold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Spoken Mastered
                    </span>
                  )}
                  <DeveloperEditTrigger
                    size="xs"
                    label="Edit"
                    target={{
                      itemKey: `word:${currentWord.id}`,
                      sectionLabel: 'Pronunciation Studio',
                      topicLabel: currentWord.category,
                      itemLabel: `${currentWord.devanagari} (${currentWord.english})`,
                      sanskritText: currentWord.devanagari,
                      phoneticHint: currentWord.phonetic,
                      defaultEmoji: currentWord.emoji,
                    }}
                  />
                </div>
              </div>

              {/* Word Visual + Large Devanagari Readout */}
              <div className="flex items-center gap-3.5 sm:gap-5">
                <div className="bevel-highlight w-16 h-16 sm:w-22 sm:h-22 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-amber-50 to-rose-50 dark:from-[#212A3E] dark:to-[#2B1A26] border-2 border-rose-200 dark:border-rose-500/35 flex items-center justify-center shrink-0 shadow-inner">
                  <WordVisual word={currentWord} size="md" />
                </div>

                <div className="space-y-0.5 sm:space-y-1 min-w-0">
                  <h2 className="font-devanagari text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white leading-tight break-words">
                    {currentWord.devanagari}
                  </h2>
                  <p className="text-sm sm:text-lg font-extrabold text-rose-700 dark:text-rose-400">
                    {wordBlueprint.iast}
                  </p>
                  <p className="font-display text-base sm:text-xl font-extrabold text-slate-800 dark:text-slate-200">
                    {currentWord.english}
                  </p>
                </div>
              </div>

              {/* Accurate Syllable & Vowel-Length Guide */}
              <div className="bevel-highlight rounded-2xl bg-white/95 dark:bg-[#212A3E]/90 border border-rose-100 dark:border-rose-500/25 p-3 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">
                      Syllable &amp; Vowel-Length Guide
                    </div>
                    <div className="font-devanagari text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {wordBlueprint.syllables.map((s) => s.devanagari).join(' · ')}
                    </div>
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
                      {wordBlueprint.syllables
                        .map((s) => {
                          const lenTag =
                            s.vowelLength === 'hrasva'
                              ? 'short'
                              : s.vowelLength === 'dirgha'
                                ? 'long'
                                : '';
                          return lenTag ? `${s.iast} (${lenTag})` : s.iast;
                        })
                        .join(' · ')}
                    </div>
                  </div>

                  <AudioSpeakerButton
                    text={currentWord.devanagari}
                    phoneticHint={currentWord.phonetic}
                    audioItemKey={`word:${currentWord.id}`}
                    size="md"
                    variant="solid-sky"
                    label="Listen First"
                    ariaLabel={`Listen to Sanskrit pronunciation of ${currentWord.devanagari}`}
                    className="min-h-[44px] px-4 shadow-[0_3px_0_#1E3A8A]"
                  />
                </div>
                <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-white/10 pt-2">
                  {wordBlueprint.summaryCue}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Microphone Capture Control + Live Level Visualizer */}
          <div className="bevel-highlight rounded-2xl bg-white dark:bg-[#212A3E] border-2 border-slate-200 dark:border-slate-700/80 p-3.5 sm:p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <motion.button
                type="button"
                disabled={isAnalyzing}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                transition={MINI_TILE_SPRING}
                onClick={isRecording ? stopRecording : () => void startRecording()}
                className={`bevel-highlight min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm sm:text-base font-extrabold rounded-2xl transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                  isRecording
                    ? 'bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_4px_0_#BE123C] ring-4 ring-rose-200 dark:ring-rose-500/35'
                    : 'bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white shadow-[0_4px_0_#047857]'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    {simpleMode ? 'Stop & Listen' : 'Stop & Check'}
                  </>
                ) : isAnalyzing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Evaluating Speech…
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" />
                    {simpleMode ? 'Record My Voice' : 'Speak Into Mic'}
                  </>
                )}
              </motion.button>

              {/* Live 8-bar Microphone Audio Meter */}
              <div className="flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#182030] border border-slate-200 dark:border-slate-700/80">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1.5">
                  {isRecording ? 'Mic Live' : 'Mic Ready'}
                </span>
                {Array.from({ length: 8 }).map((_, i) => {
                  const threshold = (i + 1) / 8;
                  const active = isRecording && micLevel >= threshold * 0.72;
                  return (
                    <span
                      key={i}
                      className={`w-1.5 rounded-full transition-all duration-75 ${
                        active ? 'bg-rose-500 dark:bg-rose-400' : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                      style={{ height: `${10 + i * 3}px` }}
                    />
                  );
                })}
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/35 p-3 flex items-start gap-2 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200"
              >
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Simple Browser Mic Playback & Compare Card */}
            {simpleMode && lastRecordingUrl && !isRecording && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="bevel-highlight rounded-2xl border-2 border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/90 dark:bg-emerald-950/35 p-3.5 sm:p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="inline-flex items-center gap-1.5 font-display text-base sm:text-lg font-extrabold text-emerald-800 dark:text-emerald-200">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      {simpleSavedWordId === currentWord.id ? 'Nice Speaking!' : 'Your Recording Is Ready'}
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-emerald-900/80 dark:text-emerald-100/80">
                      Listen to your voice and compare it with the teacher pronunciation.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={replayLearnerRecording}
                    className="arcade-press min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold text-white bg-gradient-to-b from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 rounded-xl shadow-[0_3px_0_#BE123C] cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {isReplayingSelf ? 'Playing Yours…' : 'Play My Voice'}
                  </button>

                  <AudioSpeakerButton
                    text={currentWord.devanagari}
                    phoneticHint={currentWord.phonetic}
                    audioItemKey={`word:${currentWord.id}`}
                    size="sm"
                    variant="sky"
                    label="Replay Teacher"
                    ariaLabel={`Replay teacher pronunciation of ${currentWord.devanagari}`}
                    className="min-h-[44px] px-3.5"
                  />

                  <button
                    type="button"
                    onClick={() => void startRecording()}
                    className="arcade-press min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-100 bg-white dark:bg-[#182030] border border-slate-200 dark:border-slate-700 hover:border-emerald-400 rounded-xl cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Record Again
                  </button>

                  <button
                    type="button"
                    onClick={handleNextWord}
                    className="arcade-press min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-extrabold text-orange-800 dark:text-orange-200 bg-orange-100 dark:bg-orange-950/50 border border-orange-300 dark:border-orange-500/40 rounded-xl cursor-pointer"
                  >
                    Next Word
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* Detailed Phonetic Pronunciation Assessment Card (strict scoring mode) */}
            {!simpleMode && result && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bevel-highlight rounded-2xl border-2 p-3.5 sm:p-4 space-y-3 ${
                  !result.assessable
                    ? 'bg-slate-50 dark:bg-[#182030] border-slate-300 dark:border-slate-700'
                    : result.passed
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-500/40'
                      : 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 dark:border-amber-500/40'
                }`}
              >
                {/* Top Score Row: Pronunciation Accuracy vs Recognition */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {!result.assessable ? (
                      <span className="inline-flex items-center gap-1.5 font-display text-base sm:text-lg font-extrabold text-slate-700 dark:text-slate-200">
                        <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                        Could Not Assess Clearly
                      </span>
                    ) : (
                      <>
                        <span
                          className={`font-display text-xl sm:text-2xl font-extrabold tabular-nums ${
                            result.passed
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {result.score}% Pronunciation
                        </span>
                        {result.mastered && (
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                            <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                            <Coins className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 ml-0.5" />
                            Spoken Mastered!
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {result.assessable && (result.phoneticHeard || result.heardText) && (
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Heard:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {result.phoneticHeard || result.heardText}
                      </strong>
                      {result.wordMatched && !result.passed && result.transcriptionConfidence >= 65 && (
                        <span className="text-amber-700 dark:text-amber-300 font-bold ml-1.5">
                          (Word recognized, pronunciation needs polish)
                        </span>
                      )}
                    </span>
                  )}
                </div>

                {/* Accuracy Progress Bar (only when assessable) */}
                {result.assessable && (
                  <div className="h-2.5 w-full rounded-full bg-white/85 dark:bg-slate-900/60 overflow-hidden border border-slate-200/70 dark:border-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        result.passed
                          ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
                          : 'bg-gradient-to-r from-amber-400 to-orange-500'
                      }`}
                      style={{ width: `${Math.max(6, result.score)}%` }}
                    />
                  </div>
                )}

                {/* Encouraging Child-Friendly Feedback + Coaching Tip */}
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">{result.feedback}</p>
                  <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">{result.tip}</p>
                </div>

                {/* Per-Syllable Pronunciation Breakdown */}
                {result.assessable && result.syllableAssessments.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {result.syllableAssessments.map((syl, idx) => (
                      <div
                        key={`${syl.syllable}-${idx}`}
                        className={`rounded-xl border px-3 py-2 flex items-start gap-2 ${
                          syl.status === 'correct'
                            ? 'bg-white/95 dark:bg-[#182030] border-emerald-200 dark:border-emerald-500/35'
                            : syl.status === 'incorrect'
                              ? 'bg-white/95 dark:bg-[#182030] border-rose-200 dark:border-rose-500/35'
                              : 'bg-white/95 dark:bg-[#182030] border-amber-200 dark:border-amber-500/35'
                        }`}
                      >
                        {syl.status === 'correct' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                            <span className="font-devanagari text-sm mr-1">{syl.syllable}</span>
                            <span className="text-slate-500 dark:text-slate-400 font-semibold">({syl.expectedIast})</span>
                          </div>
                          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 leading-snug">
                            {syl.note}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Phonetic Criteria Summary Row */}
                {dimensionBadges.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {dimensionBadges.map((b) => (
                      <span
                        key={b.label}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                          b.status === 'correct'
                            ? 'bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35'
                            : b.status === 'needs_work'
                              ? 'bg-amber-100/80 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-500/35'
                              : 'bg-rose-100/80 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-500/35'
                        }`}
                      >
                        {b.status === 'correct' ? '✓' : '!'} {b.label}
                      </span>
                    ))}
                  </div>
                )}

                {/* Quick Replay Teacher Audio / Hear Self / Try Again Row */}
                <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-200/70 dark:border-white/10">
                  <AudioSpeakerButton
                    text={currentWord.devanagari}
                    phoneticHint={currentWord.phonetic}
                    audioItemKey={`word:${currentWord.id}`}
                    size="sm"
                    variant="sky"
                    label="Replay Teacher"
                    ariaLabel={`Replay approved reference pronunciation of ${currentWord.devanagari}`}
                  />

                  {lastRecordingUrl && (
                    <button
                      type="button"
                      onClick={replayLearnerRecording}
                      className="arcade-press min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#182030] hover:bg-slate-50 dark:hover:bg-[#27324A] border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                      {isReplayingSelf ? 'Playing Yours…' : 'Hear My Attempt'}
                    </button>
                  )}

                  {!result.passed && (
                    <button
                      type="button"
                      disabled={isRecording || isAnalyzing}
                      onClick={() => void startRecording()}
                      className="arcade-press min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold text-emerald-800 dark:text-emerald-200 bg-emerald-100 dark:bg-emerald-950/60 hover:bg-emerald-200 dark:hover:bg-emerald-900/60 border border-emerald-300 dark:border-emerald-500/40 rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Try Again
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </div>

          {/* Prev / Next Word Controls */}
          <div className="flex items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={handlePrevWord}
              className="arcade-press bevel-highlight min-h-[44px] inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 bg-white dark:bg-[#212A3E] border-2 border-slate-200 dark:border-slate-700 hover:border-slate-300 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold rounded-xl shadow-[0_3px_0_rgba(148,163,184,0.28)] dark:shadow-[0_3px_0_rgba(0,0,0,0.35)] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Previous
            </button>
            <button
              type="button"
              onClick={handleNextWord}
              className="arcade-press bevel-highlight min-h-[44px] inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 bg-gradient-to-b from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-xs sm:text-sm font-extrabold rounded-xl shadow-[0_3px_0_#C2410C] cursor-pointer"
            >
              Next Word
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right 5 Columns: Quick Word Picker List — 2 Columns on Mobile */}
        <div className="bevel-highlight lg:col-span-5 bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700/80 rounded-2xl sm:rounded-[24px] p-3.5 sm:p-5 shadow-[0_4px_0_rgba(148,163,184,0.28)] dark:shadow-[0_4px_0_rgba(0,0,0,0.45)] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Choose a Word
            </h3>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredWords.length} words
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 max-h-[380px] lg:max-h-[520px] overflow-y-auto pr-0.5">
            {filteredWords.slice(0, 48).map((word) => {
              const active = word.id === currentWord.id;
              const mastered = practicedWordIds.includes(word.id);
              return (
                <button
                  key={word.id}
                  type="button"
                  onClick={() => selectWordWithHop(word, false)}
                  className={`arcade-press min-h-[54px] text-left rounded-xl sm:rounded-2xl border-2 p-2 sm:p-3 flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 dark:border-rose-500 shadow-[0_2px_0_#E11D48]'
                      : mastered
                        ? 'bg-emerald-50/55 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-500/35 hover:border-emerald-300'
                        : 'bg-slate-50/80 dark:bg-[#212A3E] border-slate-200 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-blue-500/50 hover:bg-white dark:hover:bg-[#253047]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-white dark:bg-[#182030] border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                      <WordVisual word={word} size="xs" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-devanagari text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                        {word.devanagari}
                      </div>
                      <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {word.english}
                      </div>
                    </div>
                  </div>

                  {mastered && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
