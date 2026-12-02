import { SANSKRIT_WORDS, type SanskritWord } from '../data/sanskritData';
import {
  areWordsConflicting,
  generateContextQuizOptions,
  getWordSemanticTopic,
  getWordTopicLabel,
  validateQuizOptions,
} from './quizOptions';

export type DailyQuestionKind =
  | 'sanskrit-to-english'
  | 'english-to-sanskrit'
  | 'audio-match'
  | 'script-only';

export interface DailyChallengeOption {
  word: SanskritWord;
  isCorrect: boolean;
}

export interface DailyChallengeQuestion {
  index: number;
  kind: DailyQuestionKind;
  promptLabel: string;
  topicLabel: string;
  target: SanskritWord;
  options: DailyChallengeOption[];
}

export interface DailyChallengeSet {
  dateKey: string;
  displayDate: string;
  challengeNumber: number;
  questions: DailyChallengeQuestion[];
}

export const DAILY_QUESTION_COUNT = 5;

/**
 * Returns local calendar date as YYYY-MM-DD so the challenge rotates at local midnight.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDisplayDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Computes consecutive daily challenge streak ending today or yesterday.
 */
export function computeDailyStreak(completedDates: string[], today: Date = new Date()): number {
  if (!completedDates.length) return 0;
  const set = new Set(completedDates);

  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayKey = getLocalDateKey(cursor);

  // If today isn't completed yet, check if yesterday's streak is still alive
  if (!set.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!set.has(getLocalDateKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (set.has(getLocalDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Calculates bonus stars earned on first completion of today's challenge.
 */
export function calculateDailyBonusStars(
  correctCount: number,
  totalQuestions: number,
  newStreak: number,
): {
  baseStars: number;
  perfectBonus: number;
  streakBonus: number;
  totalStars: number;
} {
  const baseStars =
    correctCount >= 4 ? 5 : correctCount >= 3 ? 4 : correctCount >= 1 ? 3 : 2;
  const perfectBonus = correctCount === totalQuestions ? 3 : 0;
  const streakBonus = newStreak >= 2 ? 2 : 0;
  return {
    baseStars,
    perfectBonus,
    streakBonus,
    totalStars: baseStars + perfectBonus + streakBonus,
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: readonly T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Deterministically builds today's 5-question Daily Sanskrit Challenge from SANSKRIT_WORDS,
 * ensuring every question has 4 strictly validated, contextually relevant options
 * from the exact same semantic topic (e.g., Fruits with Fruits, Birds with Birds, Colors with Colors).
 */
export function generateDailyChallenge(date: Date = new Date()): DailyChallengeSet {
  const dateKey = getLocalDateKey(date);
  const displayDate = getDisplayDate(date);

  // Day counter since Jan 1, 2026 for a friendly edition number
  const epochStart = new Date(2026, 0, 1).getTime();
  const midnightToday = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const challengeNumber = Math.max(1, Math.floor((midnightToday - epochStart) / 86400000) + 1);

  const rand = mulberry32(hashString(`shabdafun-daily-v2-${dateKey}`));

  // Pick 5 distinct words spanning 5 distinct semantic topics & categories
  const shuffledAll = seededShuffle(SANSKRIT_WORDS, rand);
  const chosenTargets: SanskritWord[] = [];
  const usedTopics = new Set<string>();
  const usedCategories = new Set<string>();

  for (const word of shuffledAll) {
    if (chosenTargets.length >= DAILY_QUESTION_COUNT) break;
    const topic = getWordSemanticTopic(word);
    if (
      !usedTopics.has(topic) &&
      !usedCategories.has(word.category) &&
      !chosenTargets.some((t) => areWordsConflicting(t, word))
    ) {
      chosenTargets.push(word);
      usedTopics.add(topic);
      usedCategories.add(word.category);
    }
  }
  for (const word of shuffledAll) {
    if (chosenTargets.length >= DAILY_QUESTION_COUNT) break;
    const topic = getWordSemanticTopic(word);
    if (!usedTopics.has(topic) && !chosenTargets.some((t) => areWordsConflicting(t, word))) {
      chosenTargets.push(word);
      usedTopics.add(topic);
    }
  }

  const questionTemplate: { kind: DailyQuestionKind; promptLabel: string }[] = [
    { kind: 'sanskrit-to-english', promptLabel: 'What does this Sanskrit word mean?' },
    { kind: 'english-to-sanskrit', promptLabel: 'Which Sanskrit word matches this meaning?' },
    { kind: 'audio-match', promptLabel: 'Listen carefully and choose the matching word!' },
    { kind: 'script-only', promptLabel: 'Read the Devanagari script without sound hints!' },
    { kind: 'english-to-sanskrit', promptLabel: 'Final Challenge: Pick the right Sanskrit word!' },
  ];

  const questions: DailyChallengeQuestion[] = chosenTargets.map((target, idx) => {
    const template = questionTemplate[idx % questionTemplate.length];

    // Generate 1 correct + 3 strictly same-topic distractors and validate before rendering
    let optionWords = generateContextQuizOptions(target, 3, rand);
    if (!validateQuizOptions(target, optionWords, 4, true).valid) {
      optionWords = generateContextQuizOptions(target, 3, rand);
    }

    const options: DailyChallengeOption[] = optionWords.map((word) => ({
      word,
      isCorrect: word.id === target.id,
    }));

    return {
      index: idx,
      kind: template.kind,
      promptLabel: template.promptLabel,
      topicLabel: getWordTopicLabel(target),
      target,
      options,
    };
  });

  return {
    dateKey,
    displayDate,
    challengeNumber,
    questions,
  };
}
