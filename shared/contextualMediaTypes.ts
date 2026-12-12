export type ContextualMediaKind = 'image' | 'video' | 'animation' | 'audio';

export interface ContextualAbhyasaBinding {
  exerciseId: string;
  questionId: string;
  optionIndex?: 0 | 1 | 2 | 3;
}

export interface ContextualImageAsset {
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  altText?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ContextualVideoAsset {
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  altText?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ContextualAnimationAsset {
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  altText?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ContextualAudioAsset {
  url: string;
  filename: string;
  mimeType: string;
  format: 'webm' | 'wav' | 'mp3' | 'ogg' | 'm4a';
  sizeBytes: number;
  durationSec?: number;
  source: 'recorded' | 'uploaded';
  updatedAt: string;
  updatedBy: string;
}

export interface ContextualMediaOverride {
  itemKey: string;
  sectionLabel: string;
  topicLabel: string;
  itemLabel: string;
  sanskritText?: string;
  image?: ContextualImageAsset | null;
  video?: ContextualVideoAsset | null;
  /** Custom developer vocabulary animation (animated WebP, SVG, GIF, WebM, or short MP4) */
  animation?: ContextualAnimationAsset | null;
  /** Controls whether published learners see the uploaded image, video, custom animation, or built-in default visual */
  activeVisualMode: 'default' | 'image' | 'video' | 'animation';
  /** Custom developer microphone recording or uploaded audio; when null/undefined, approved VEXYL Aryan voice plays */
  audio?: ContextualAudioAsset | null;
  abhyasaBinding?: ContextualAbhyasaBinding;
  updatedAt: string;
}

export interface RecycleBinEntry {
  id: string;
  kind: ContextualMediaKind;
  itemKey: string;
  sectionLabel: string;
  topicLabel: string;
  itemLabel: string;
  sanskritText?: string;
  filename: string;
  mimeType: string;
  format?: 'webm' | 'wav' | 'mp3' | 'ogg' | 'm4a';
  sizeBytes: number;
  durationSec?: number;
  altText?: string;
  source?: 'recorded' | 'uploaded';
  abhyasaBinding?: ContextualAbhyasaBinding;
  deletedAt: string;
  deletedBy: string;
  /** Minimum 30-day recovery window (ISO timestamp) — never auto-purged prior to this date */
  retainUntil: string;
}

export interface ContextualMediaManifestResponse {
  overrides: Record<string, ContextualMediaOverride>;
  updatedAt: string;
}

export interface ContextualEditTarget {
  itemKey: string;
  sectionLabel: string;
  topicLabel: string;
  itemLabel: string;
  sanskritText?: string;
  phoneticHint?: string;
  language?: 'sa' | 'en';
  /** Optional default visual preview URL/emoji shown when no custom upload is active */
  defaultImageUrl?: string;
  defaultVideoUrl?: string;
  defaultEmoji?: string;
  /** Which media tabs are relevant for this specific item (default: image + video + audio) */
  supportsVisual?: boolean;
  supportsAudio?: boolean;
  /** Enables contextual Clue Star Cost & Learner Star Wallet controls inside ContextualMediaSheet */
  supportsClueStars?: boolean;
  /** Optional initial section to focus when opening ContextualMediaSheet */
  initialTab?: 'media' | 'stars';
  abhyasaBinding?: ContextualAbhyasaBinding;
}
