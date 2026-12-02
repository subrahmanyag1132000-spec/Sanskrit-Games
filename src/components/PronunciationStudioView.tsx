import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Coins,
  Mic,
  RefreshCw,
  Square,
  Star,
  Volume2,
} from 'lucide-react';
import { SANSKRIT_WORDS, type SanskritWord } from '../data/sanskritData';
import { getWordSemanticTopic } from '../utils/quizOptions';
import {
  playNextWordFrogCroak,
  playPop,
  speakCompanionFeedback,
  speakSanskrit,
} from '../utils/sound';
import { FrogCompanionBanner, type CompanionMood } from './FrogCompanionBanner';
import { WordVisual } from './WordVisual';
import { MINI_TILE_SPRING } from './ArcadeTileElements';

interface PronunciationStudioViewProps {
  initialWordId?: string | null;
  practicedWordIds: string[];
  onPronunciationSuccess: (word: SanskritWord, score: number, isFirstTime: boolean) => void;
  onPronunciationAttempt: () => void;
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

interface PronunciationResult {
  heardText: string;
  score: number;
  passed: boolean;
  feedback: string;
  tip: string;
}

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

export const PronunciationStudioView: React.FC<PronunciationStudioViewProps> = ({
  initialWordId,
  practicedWordIds,
  onPronunciationSuccess,
  onPronunciationAttempt,
  onBackHome,
}) => {
  const [filter, setFilter] = useState<StudioFilter>(() => (initialWordId ? 'all' : 'starter'));
  const [selectedWordId, setSelectedWordId] = useState<string>(() => initialWordId || 'gaja');

  const [isRecording, setIsRecording] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<PronunciationResult | null>(null);

  const [companionMood, setCompanionMood] = useState<CompanionMood>('idle');
  const [companionMessage, setCompanionMessage] = useState(
    'Tap Listen to hear the Sanskrit word, then press Speak Into Mic!',
  );
  const [companionSubtext, setCompanionSubtext] = useState(
    'Manduka listens closely and rewards every clear word with +1 Star and +25 Coins.',
  );
  const [reactionKey, setReactionKey] = useState(0);
  const [mouthOpen, setMouthOpen] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (initialWordId) {
      setFilter('all');
      setSelectedWordId(initialWordId);
      setResult(null);
      setErrorMessage(null);
    }
  }, [initialWordId]);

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
    };
  }, [cleanupRecordingResources]);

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

  const selectWordWithHop = useCallback((nextWord: SanskritWord, withCroak = true) => {
    setSelectedWordId(nextWord.id);
    setResult(null);
    setErrorMessage(null);
    if (withCroak) {
      playNextWordFrogCroak();
      setCompanionMood('hopping');
      setReactionKey((k) => k + 1);
      setCompanionMessage(`Croak! Croak! Let’s practice ${nextWord.devanagari}!`);
      setCompanionSubtext(`Meaning: ${nextWord.english} · Say "${nextWord.phonetic}" clearly.`);
    }
  }, []);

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

  const evaluateRecording = useCallback(
    async (blob: Blob, word: SanskritWord) => {
      setIsAnalyzing(true);
      onPronunciationAttempt();

      try {
        const audioBase64 = await blobToBase64(blob);
        const mimeType = blob.type || 'audio/webm';
        const res = await fetch('/api/pronunciation-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType,
            targetDevanagari: word.devanagari,
            targetIast: word.iast,
            targetPhonetic: word.phonetic,
            targetEnglish: word.english,
          }),
        });

        const data = (await res.json()) as Partial<PronunciationResult> & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not check your recording right now.');
        }

        const evalResult: PronunciationResult = {
          heardText: data.heardText ?? '',
          score: typeof data.score === 'number' ? data.score : 0,
          passed: Boolean(data.passed),
          feedback: data.feedback ?? 'Nice try! Let’s listen and practice again.',
          tip: data.tip ?? `Say "${word.phonetic}" slowly and clearly.`,
        };

        setResult(evalResult);
        setReactionKey((k) => k + 1);

        if (evalResult.passed) {
          const isFirstTime = !practicedWordIds.includes(word.id);
          setCompanionMood('correct');
          setCompanionMessage(`उत्तमम्! ${evalResult.score}% match on ${word.devanagari}!`);
          setCompanionSubtext(evalResult.feedback);
          speakCompanionFeedback('correct', (state) => setMouthOpen(state.mouthOpen));
          onPronunciationSuccess(word, evalResult.score, isFirstTime);
        } else {
          setCompanionMood('wrong');
          setCompanionMessage('Uh-un! Na-na-na-na!');
          setCompanionSubtext(evalResult.tip);
          speakCompanionFeedback('wrong', (state) => setMouthOpen(state.mouthOpen));
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Could not reach the pronunciation coach. Please try again.';
        setErrorMessage(msg);
        setCompanionMood('idle');
        setCompanionMessage('Oops, something interrupted the recording.');
        setCompanionSubtext(msg);
      } finally {
        setIsAnalyzing(false);
      }
    },
    [onPronunciationAttempt, onPronunciationSuccess, practicedWordIds],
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

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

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
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
        void evaluateRecording(audioBlob, activeWordSnapshot);
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setCompanionMood('idle');
      setCompanionMessage(`Listening… Say "${currentWord.devanagari}" (${currentWord.phonetic}) now!`);
      setCompanionSubtext('Tap Stop & Check when you finish speaking (auto-stops in 4.5 seconds).');

      autoStopTimerRef.current = window.setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state === 'recording') {
          recorderRef.current.stop();
          setIsRecording(false);
        }
      }, 4500);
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
  }, [cleanupRecordingResources, currentWord, evaluateRecording]);

  const filterTabs: { id: StudioFilter; label: string }[] = [
    { id: 'starter', label: 'Starter Favorites' },
    { id: 'fruits', label: 'Fruits' },
    { id: 'animals', label: 'Animals & Birds' },
    { id: 'colors', label: 'Colors' },
    { id: 'numbers', label: 'Numbers' },
    { id: 'plural', label: 'Plural (बहुवचनम्)' },
    { id: 'all', label: `All (${SANSKRIT_WORDS.length})` },
  ];

  return (
    <section className="space-y-7">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-rose-700">
            वाक्-अभ्यासः <span aria-hidden="true">·</span> {practicedWordIds.length} Sanskrit words spoken clearly
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 mt-1">
            Sanskrit Pronunciation Studio
          </h1>
          <p className="text-slate-600 mt-2 max-w-2xl">
            Listen to our studio Sanskrit teacher, speak the word into your microphone, and get instant phonetic feedback from Manduka!
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            playPop();
            onBackHome();
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-slate-700 bg-white border-2 border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer self-start md:self-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Arcade
        </button>
      </div>

      {/* Topic Filter Strip */}
      <div className="flex items-center gap-1.5 flex-wrap p-1.5 bg-slate-200/70 rounded-2xl">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              playPop();
              setFilter(tab.id);
              setResult(null);
              setErrorMessage(null);
            }}
            className={`px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              filter === tab.id
                ? 'bg-white text-slate-900 shadow-[0_2px_0_rgba(148,163,184,0.35)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Manduka Frog Companion Feedback */}
      <FrogCompanionBanner
        mood={companionMood}
        mouthOpen={mouthOpen}
        reactionKey={reactionKey}
        message={companionMessage}
        subtext={companionSubtext}
      />

      {/* Main 3D Pronunciation Practice Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-gradient-to-b from-rose-50/70 via-white to-amber-50/40 border-2 border-rose-200 rounded-[28px] p-6 sm:p-8 shadow-[0_7px_0_#E11D48,0_16px_30px_-10px_rgba(225,29,72,0.18)] space-y-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentWord.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
              className="space-y-6"
            >
              {/* Word Metadata Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500">
                <span>
                  {currentWord.category} <span aria-hidden="true">·</span>{' '}
                  {currentWord.vachana === 'bahuvachana' ? 'बहुवचनम् (Plural)' : 'एकवचनम् (Singular)'}{' '}
                  <span aria-hidden="true">·</span> Word {currentIndex + 1} of {filteredWords.length}
                </span>
                {isAlreadyMastered && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-extrabold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Spoken Mastered
                  </span>
                )}
              </div>

              {/* Word Visual + Large Devanagari Readout */}
              <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
                <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-amber-50 to-rose-50 border-2 border-rose-200 flex items-center justify-center shrink-0 shadow-inner">
                  <WordVisual word={currentWord} size="lg" />
                </div>

                <div className="space-y-1.5 min-w-0">
                  <h2 className="font-devanagari text-4xl sm:text-5xl font-extrabold text-slate-900 leading-tight">
                    {currentWord.devanagari}
                  </h2>
                  <p className="text-lg font-extrabold text-rose-700">
                    {currentWord.phonetic}{' '}
                    <span className="text-slate-400 font-semibold text-sm">({currentWord.iast})</span>
                  </p>
                  <p className="font-display text-xl font-extrabold text-slate-800">
                    {currentWord.english}
                  </p>
                </div>
              </div>

              {/* Syllable Breakdown */}
              <div className="rounded-2xl bg-white/90 border border-rose-100 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Slow Syllable Guide
                  </div>
                  <div className="font-devanagari text-xl font-extrabold text-slate-900 mt-0.5">
                    {currentWord.syllables.map((s) => s.dev).join('  ·  ')}
                  </div>
                  <div className="text-xs font-semibold text-slate-500 mt-0.5">
                    {currentWord.syllables.map((s) => s.rom).join(' · ')}
                  </div>
                </div>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  transition={MINI_TILE_SPRING}
                  onClick={() => speakSanskrit(currentWord.devanagari, currentWord.phonetic)}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-sky-600 hover:bg-sky-700 text-white text-sm font-extrabold rounded-2xl shadow-[0_4px_0_#0369A1] cursor-pointer whitespace-nowrap"
                >
                  <Volume2 className="w-4 h-4" />
                  Listen First
                </motion.button>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Microphone Capture Control + Live Level Visualizer */}
          <div className="rounded-2xl bg-white border-2 border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <motion.button
                  type="button"
                  disabled={isAnalyzing}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  transition={MINI_TILE_SPRING}
                  onClick={isRecording ? stopRecording : () => void startRecording()}
                  className={`inline-flex items-center gap-2.5 px-6 py-3.5 text-sm sm:text-base font-extrabold rounded-2xl transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                    isRecording
                      ? 'bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_4px_0_#BE123C] ring-4 ring-rose-200'
                      : 'bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white shadow-[0_4px_0_#047857]'
                  }`}
                >
                  {isRecording ? (
                    <>
                      <Square className="w-4 h-4 fill-current" />
                      Stop & Check
                    </>
                  ) : isAnalyzing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Checking Voice…
                    </>
                  ) : (
                    <>
                      <Mic className="w-5 h-5" />
                      Speak Into Mic
                    </>
                  )}
                </motion.button>
              </div>

              {/* Live 8-bar Microphone Audio Meter */}
              <div className="flex items-center gap-1.5 h-10 px-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 mr-1.5">
                  {isRecording ? 'Mic Live' : 'Mic Ready'}
                </span>
                {Array.from({ length: 8 }).map((_, i) => {
                  const threshold = (i + 1) / 8;
                  const active = isRecording && micLevel >= threshold * 0.72;
                  return (
                    <span
                      key={i}
                      className={`w-1.5 rounded-full transition-all duration-75 ${
                        active ? 'bg-rose-500' : 'bg-slate-200'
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
                className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-amber-900"
              >
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Real Pronunciation Score Card */}
            {result && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-2xl border-2 p-4 space-y-3 ${
                  result.passed
                    ? 'bg-emerald-50/90 border-emerald-300'
                    : 'bg-amber-50/90 border-amber-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-display text-2xl font-extrabold tabular-nums ${
                        result.passed ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {result.score}% Match
                    </span>
                    {result.passed && (
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-700">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                        <Coins className="w-3.5 h-3.5 text-amber-600 ml-1" />
                        Reward Earned!
                      </span>
                    )}
                  </div>
                  {result.heardText && (
                    <span className="text-xs font-bold text-slate-600">
                      Heard: <strong className="font-devanagari text-slate-900">{result.heardText}</strong>
                    </span>
                  )}
                </div>

                <div className="h-2.5 w-full rounded-full bg-white/80 overflow-hidden border border-slate-200/70">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      result.passed
                        ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
                        : 'bg-gradient-to-r from-amber-400 to-orange-500'
                    }`}
                    style={{ width: `${Math.max(6, result.score)}%` }}
                  />
                </div>

                <p className="text-sm font-bold text-slate-800">{result.feedback}</p>
                <p className="text-xs font-medium text-slate-600">{result.tip}</p>
              </motion.div>
            )}
          </div>

          {/* Prev / Next Word Controls */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handlePrevWord}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border-2 border-slate-200 hover:border-slate-300 text-slate-700 text-sm font-bold rounded-xl cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Previous Word
            </button>
            <button
              type="button"
              onClick={handleNextWord}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-gradient-to-b from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-sm font-extrabold rounded-xl shadow-[0_4px_0_#C2410C] cursor-pointer"
            >
              Next Word
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right 5 Columns: Quick Word Picker List */}
        <div className="lg:col-span-5 bg-white border-2 border-slate-200 rounded-[24px] p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-extrabold text-slate-900">
              Choose a Word to Speak
            </h3>
            <span className="text-xs font-bold text-slate-500 tabular-nums">
              {filteredWords.length} words
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 max-h-[520px] overflow-y-auto pr-1">
            {filteredWords.slice(0, 48).map((word) => {
              const active = word.id === currentWord.id;
              const mastered = practicedWordIds.includes(word.id);
              return (
                <button
                  key={word.id}
                  type="button"
                  onClick={() => selectWordWithHop(word, false)}
                  className={`text-left rounded-2xl border-2 p-3 flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    active
                      ? 'bg-rose-50 border-rose-400 shadow-[0_3px_0_#E11D48]'
                      : mastered
                        ? 'bg-emerald-50/50 border-emerald-200 hover:border-emerald-300'
                        : 'bg-slate-50/70 border-slate-200 hover:border-sky-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                      <WordVisual word={word} size="xs" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-devanagari text-lg font-extrabold text-slate-900 truncate">
                        {word.devanagari}
                      </div>
                      <div className="text-xs font-semibold text-slate-600 truncate">
                        {word.english} <span aria-hidden="true">·</span> {word.phonetic}
                      </div>
                    </div>
                  </div>

                  {mastered && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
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
