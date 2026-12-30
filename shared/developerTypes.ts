import type { GameId } from '../src/data/sanskritData.ts';

export type DevModuleId =
  | 'overview'
  | 'voice-studio'
  | 'sections'
  | 'topics'
  | 'qa-editor'
  | 'question-preview'
  | 'questions'
  | 'media'
  | 'media-manager'
  | 'sanskrit-content'
  | 'exercises'
  | 'games'
  | 'learners'
  | 'leaderboards'
  | 'leaderboard-challenges'
  | 'audio-library'
  | 'site-settings'
  | 'versions'
  | 'security'
  | 'account-security';

export type RecordingWorkflowStatus =
  | 'not_recorded'
  | 'recorded'
  | 'pending_review'
  | 'approved'
  | 'published';

export type ItemAudioSourceMode = 'my_voice' | 'ai_approved';

export type RecordableItemType =
  | 'topic_title'
  | 'question'
  | 'answer_option'
  | 'instruction'
  | 'example'
  | 'explanation'
  | 'letter'
  | 'vocabulary'
  | 'sentence'
  | 'grammar'
  | 'verb_form'
  | 'vachana'
  | 'story'
  | 'subhashita'
  | 'shloka'
  | 'game_instruction'
  | 'activity';

export interface RecordingFileVersion {
  version: number;
  filename: string;
  publicUrl: string;
  storageRef: string;
  mimeType: string;
  format: 'webm' | 'wav' | 'mp3' | 'ogg' | 'm4a';
  durationSec: number;
  sizeBytes: number;
  recordedAt: string;
  recordedBy: string;
  notes?: string;
}

export interface DevVoiceRecordingAsset {
  id: string;
  itemKey: string;
  section: 1 | 2 | 3 | 4 | 'general';
  topicId?: string;
  topicCode?: string;
  questionId?: string;
  optionIndex?: 0 | 1 | 2 | 3;
  itemType: RecordableItemType;
  label: string;
  sanskritText: string;
  englishHint?: string;
  audioSourceMode: ItemAudioSourceMode;
  workflowStatus: RecordingWorkflowStatus;
  currentRecording: RecordingFileVersion | null;
  versions: RecordingFileVersion[];
  createdAt: string;
  updatedAt: string;
  approvedAt?: string | null;
  publishedAt?: string | null;
}

export interface PublishedVoiceOverrideEntry {
  itemKey: string;
  sanskritText: string;
  publicUrl: string;
  mimeType: string;
  version: number;
  assetId: string;
  updatedAt: string;
}

export interface DevSectionMeta {
  section: 1 | 2 | 3 | 4;
  titleSanskrit: string;
  titleEnglish: string;
  description: string;
  order: number;
  enabled: boolean;
  status: 'published' | 'draft';
  updatedAt: string;
}

export type SanskritContentCategory =
  | 'letter'
  | 'vocabulary'
  | 'sentence'
  | 'grammar'
  | 'verb_form'
  | 'vachana'
  | 'story'
  | 'subhashita'
  | 'shloka'
  | 'instruction'
  | 'explanation'
  | 'game_instruction';

export interface DevSanskritContentItem {
  id: string;
  category: SanskritContentCategory;
  section?: 1 | 2 | 3 | 4 | null;
  topicId?: string;
  title: string;
  sanskritText: string;
  iast?: string;
  englishMeaning: string;
  grammarNote?: string;
  singularForm?: string;
  pluralForm?: string;
  imageUrl?: string;
  videoUrl?: string;
  altText?: string;
  status: 'draft' | 'published';
  order: number;
  updatedAt: string;
  previousVersion?: {
    title: string;
    sanskritText: string;
    englishMeaning: string;
    savedAt: string;
  } | null;
}

export interface DevGameConfig {
  id: GameId | 'pronunciation-studio' | 'daily-challenge';
  title: string;
  sanskritTitle: string;
  description: string;
  instructions: string;
  enabled: boolean;
  order: number;
  questionCount: number;
  difficulty: 'easy' | 'medium' | 'challenge';
  ageGroups: ('5-7' | '8-10' | '11-14')[];
  status: 'draft' | 'published';
  updatedAt: string;
}

export interface DevHomeCategoryTileConfig {
  id: 'abhyasa' | 'arcade' | 'wordbook' | 'map' | 'stars' | 'leaderboard';
  title: string;
  sanskritLabel: string;
  subtitle: string;
  ctaLabel: string;
  visible: boolean;
  order: number;
}

export interface DevSiteSettings {
  homepageKicker: string;
  homepageHeadline: string;
  navLabels: {
    arcade: string;
    abhyasa: string;
    leaderboard: string;
    wordbook: string;
    stars: string;
  };
  categoryTiles: DevHomeCategoryTileConfig[];
  themeDefault: 'system' | 'light' | 'dark';
  ageGroupConfig: {
    enabledGroups: ('5-7' | '8-10' | '11-14')[];
    defaultGroup: '5-7' | '8-10' | '11-14';
  };
  audioPreferences: {
    preferDeveloperRecordingsWhenPublished: boolean;
    autoPlayQuestionAudio: boolean;
    duckAmbientDuringSpeech: boolean;
  };
  announcement: {
    enabled: boolean;
    title: string;
    message: string;
    tone: 'info' | 'celebration' | 'update';
  };
  status: 'draft' | 'published';
  updatedAt: string;
}

export interface DevAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  module: DevModuleId | 'auth';
  action: string;
  summary: string;
  targetId?: string;
}

export interface GlobalAudioSettings {
  ambient: {
    tracks: {
      birds: boolean;
      pond: boolean;
      breeze: boolean;
      chimes: boolean;
    };
    volume: number; // 0..1
    muted: boolean;
  };
  voiceVolume: number; // 0..1
  voiceMuted: boolean;
  sfxVolume: number; // 0..1
  sfxMuted: boolean;
  updatedAt: string;
}

export interface PublicSiteConfigResponse {
  settings: DevSiteSettings;
  games: DevGameConfig[];
  sections: DevSectionMeta[];
  updatedAt: string;
}
