/**
 * Shared types for ShabdaFun's server-authoritative Star Economy & Manduka's Pond Clue Hint System.
 */

export type StarTransactionType =
  | 'earn'
  | 'spend_clue'
  | 'refund_clue'
  | 'dev_adjust'
  | 'legacy_sync';

export type StarEarnActivity =
  | 'manduka-hop'
  | 'chitra-match'
  | 'shabda-blocks'
  | 'smriti-cards'
  | 'sandhi-lab'
  | 'word-seek'
  | 'abhyasa'
  | 'daily-challenge'
  | 'pronunciation-studio'
  | 'wordbook';

export interface CluePricingConfig {
  /** Common default star cost applied to all clues without a custom per-clue override (0 = free). */
  defaultCost: number;
  /** Optional per-clue star cost overrides keyed by clue itemKey (e.g. "word:gajah"). 0 = free. */
  perClueCosts: Record<string, number>;
  updatedAt: string;
  updatedBy: string;
}

export interface StarTransactionRecord {
  id: string;
  uid: string;
  type: StarTransactionType;
  /** Positive for credits (+3), negative for deductions (-3), or 0 for free clue unlocks. */
  amount: number;
  /** Authoritative balance immediately after this transaction (always >= 0). */
  balanceAfter: number;
  reason: string;
  activity: string;
  clueKey?: string;
  roundSessionId?: string;
  questionIndex?: number;
  unlockReceiptId?: string;
  idempotencyKey?: string;
  actor: string;
  createdAt: string;
}

export interface LearnerStarWalletSummary {
  uid: string;
  email?: string;
  displayName?: string;
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  legacyMigrated: boolean;
  transactionCount: number;
  updatedAt: string;
}

export interface UnlockClueRequest {
  clueKey: string;
  roundSessionId: string;
  questionIndex: number;
  wordLabel?: string;
}

export interface UnlockClueSuccessResponse {
  ok: true;
  alreadyUnlocked: boolean;
  costCharged: number;
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  unlockReceiptId: string;
  transaction?: StarTransactionRecord;
}

export interface UnlockClueInsufficientResponse {
  ok: false;
  code: 'INSUFFICIENT_STARS';
  error: string;
  required: number;
  balance: number;
  shortfall: number;
}

export interface StarWalletResponse {
  wallet: LearnerStarWalletSummary;
  recentTransactions: StarTransactionRecord[];
  pricing: CluePricingConfig;
}

export interface DeveloperLearnerListResponse {
  learners: LearnerStarWalletSummary[];
  pricing: CluePricingConfig;
}

export interface DeveloperLearnerTransactionsResponse {
  wallet: LearnerStarWalletSummary;
  transactions: StarTransactionRecord[];
}

export const STAR_ECONOMY_LIMITS = {
  DEFAULT_CLUE_COST: 3,
  MIN_CLUE_COST: 0,
  MAX_CLUE_COST: 50,
  MAX_DEV_ADJUST_DELTA: 1000,
  MAX_EARN_PER_EVENT: 5,
  MAX_LEGACY_INITIAL_STARS: 5000,
  REFUND_WINDOW_MS: 30_000,
} as const;

export function resolveEffectiveClueCost(
  pricing: Pick<CluePricingConfig, 'defaultCost' | 'perClueCosts'> | null | undefined,
  clueKey: string,
): { cost: number; isCustom: boolean } {
  if (!pricing) {
    return { cost: STAR_ECONOMY_LIMITS.DEFAULT_CLUE_COST, isCustom: false };
  }
  const hasOverride =
    clueKey in pricing.perClueCosts &&
    typeof pricing.perClueCosts[clueKey] === 'number' &&
    Number.isFinite(pricing.perClueCosts[clueKey]);
  if (hasOverride) {
    return {
      cost: Math.max(
        STAR_ECONOMY_LIMITS.MIN_CLUE_COST,
        Math.min(STAR_ECONOMY_LIMITS.MAX_CLUE_COST, Math.round(pricing.perClueCosts[clueKey])),
      ),
      isCustom: true,
    };
  }
  const fallback =
    typeof pricing.defaultCost === 'number' && Number.isFinite(pricing.defaultCost)
      ? Math.max(
          STAR_ECONOMY_LIMITS.MIN_CLUE_COST,
          Math.min(STAR_ECONOMY_LIMITS.MAX_CLUE_COST, Math.round(pricing.defaultCost)),
        )
      : STAR_ECONOMY_LIMITS.DEFAULT_CLUE_COST;
  return { cost: fallback, isCustom: false };
}
