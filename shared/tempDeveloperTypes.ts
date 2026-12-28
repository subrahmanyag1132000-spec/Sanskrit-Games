export type DeveloperRole = 'SUPER_ADMIN' | 'TEMPORARY_DEVELOPER';

export type SubmissionStatus =
  | 'Draft'
  | 'Submitted'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Published';

export type SubmissionChangeType =
  | 'vocabulary_audio'
  | 'question_audio'
  | 'answer_audio'
  | 'image_asset'
  | 'animation_asset'
  | 'learning_asset'
  | 'proposed_vocabulary'
  | 'proposed_content';

export type StagedAssetKind = 'audio' | 'image' | 'animation' | 'video' | 'content';

export interface StagedFileMetadata {
  fileId: string;
  originalFilename: string;
  storedFilename: string;
  kind: Exclude<StagedAssetKind, 'content'>;
  mimeType: string;
  format: string;
  sizeBytes: number;
  sha256: string;
  durationSec?: number;
  uploadedAt: string;
  /** Signed private preview URL hydrated per-request by backend */
  previewUrl?: string;
}

export interface ExistingAssetSnapshot {
  itemKey: string;
  audioId?: string;
  sectionLabel?: string;
  topicLabel?: string;
  itemLabel?: string;
  sanskritText?: string;
  englishMeaning?: string;
  existingAudioUrl?: string | null;
  existingAudioSource?: 'dev_voice' | 'contextual_override' | 'vexyl_library' | 'none';
  existingVisualUrl?: string | null;
  existingVisualKind?: 'image' | 'animation' | 'video' | 'default' | 'none';
  capturedAt: string;
}

export interface ProposedContentPayload {
  category:
    | 'vocabulary'
    | 'letter'
    | 'sentence'
    | 'grammar'
    | 'verb_form'
    | 'vachana'
    | 'instruction'
    | 'explanation'
    | 'story'
    | 'subhashita'
    | 'shloka'
    | 'game_instruction';
  section?: 1 | 2 | 3 | 4 | null;
  topicId?: string;
  title: string;
  sanskritText: string;
  iast?: string;
  englishMeaning: string;
  singularForm?: string;
  pluralForm?: string;
  grammarNote?: string;
  altText?: string;
}

export interface SubmissionStatusTransition {
  from: SubmissionStatus | null;
  to: SubmissionStatus;
  at: string;
  byEmail: string;
  byRole: DeveloperRole;
  note?: string;
}

export interface PublishedBackupMetadata {
  backupId: string;
  publishedAt: string;
  publishedBy: string;
  targetStore: 'contextual_media' | 'dev_voice' | 'dev_cms';
  targetItemKey: string;
  createdNewRecord: boolean;
  /** File path inside developer-staging/backups/<submissionId>/ if a previous production file existed */
  backupFilename?: string | null;
  previousOverrideJson?: string | null;
  previousVoiceAssetJson?: string | null;
  createdCmsItemId?: string | null;
  previousCmsItemJson?: string | null;
  publishedFilename?: string | null;
  rolledBackAt?: string | null;
  rolledBackBy?: string | null;
}

export interface DeveloperSubmission {
  id: string;
  batchId: string | null;
  developerEmail: string;
  developerUid: string;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
  changeType: SubmissionChangeType;
  status: SubmissionStatus;
  /** Target mapping metadata in ShabdaFun */
  targetItemKey: string;
  targetSection: string;
  targetTopic: string;
  targetLabel: string;
  sanskritWordOrText: string;
  englishMeaning?: string;
  questionText?: string;
  answerText?: string;
  audioId?: string;
  notes?: string;
  rejectionReason?: string | null;
  reviewerNotes?: string | null;
  files: StagedFileMetadata[];
  proposedContent?: ProposedContentPayload | null;
  existingAsset?: ExistingAssetSnapshot | null;
  backup?: PublishedBackupMetadata | null;
  canRollback?: boolean;
  statusHistory: SubmissionStatusTransition[];
}

export interface TempDeveloperAccessPolicy {
  email: string;
  role: 'TEMPORARY_DEVELOPER';
  enabled: boolean;
  revoked: boolean;
  revokedAt: string | null;
  revokedBy: string | null;
  expiresAt: string | null;
  updatedAt: string;
  updatedBy: string;
  notes: string;
}

export interface TempDeveloperAccessEvaluation {
  isActive: boolean;
  reason: 'active' | 'disabled' | 'revoked' | 'expired';
  policy: TempDeveloperAccessPolicy;
}

export type TempDeveloperAuditAction =
  | 'upload_staged_asset'
  | 'update_draft'
  | 'submit_for_approval'
  | 'submit_batch_for_approval'
  | 'approve_submission'
  | 'reject_submission'
  | 'batch_approve'
  | 'batch_reject'
  | 'publish_approved'
  | 'rollback_published'
  | 'update_access_policy'
  | 'revoke_access'
  | 'restore_access'
  | 'unauthorized_action_blocked'
  | 'revoked_or_expired_blocked';

export interface TempDeveloperAuditEvent {
  id: string;
  timestamp: string;
  action: TempDeveloperAuditAction;
  actorEmail: string;
  actorUid: string;
  actorRole: DeveloperRole | 'LEARNER' | 'ANONYMOUS';
  allowed: boolean;
  targetId?: string;
  endpoint?: string;
  method?: string;
  summary: string;
  reason?: string;
}

export interface CatalogMappingItem {
  itemKey: string;
  kind: 'vocabulary' | 'abhyasa_question' | 'abhyasa_answer' | 'cms_content' | 'audio_library';
  sectionLabel: string;
  topicLabel: string;
  label: string;
  sanskritText: string;
  englishMeaning?: string;
  audioId?: string;
  existingAudioUrl?: string | null;
  existingAudioSource: 'dev_voice' | 'contextual_override' | 'vexyl_library' | 'none';
  existingVisualUrl?: string | null;
  existingVisualKind: 'image' | 'animation' | 'video' | 'default' | 'none';
}

export interface OwnerDailyApprovalDashboardResponse {
  submissions: DeveloperSubmission[];
  policyEvaluation: TempDeveloperAccessEvaluation;
  auditLog: TempDeveloperAuditEvent[];
  summary: {
    total: number;
    todayCount: number;
    draftCount: number;
    pendingApprovalCount: number;
    approvedReadyCount: number;
    publishedCount: number;
    rejectedCount: number;
    blockedAttemptsCount: number;
  };
}
