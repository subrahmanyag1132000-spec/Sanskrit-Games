import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  STAR_ECONOMY_LIMITS,
  resolveEffectiveClueCost,
  type CluePricingConfig,
  type LearnerStarWalletSummary,
  type StarEarnActivity,
  type StarTransactionRecord,
  type UnlockClueInsufficientResponse,
  type UnlockClueSuccessResponse,
} from '../shared/starEconomyTypes.ts';

interface ClueUnlockRecord {
  unlockKey: string;
  receiptId: string;
  clueKey: string;
  roundSessionId: string;
  questionIndex: number;
  costPaid: number;
  unlockedAtMs: number;
  refunded: boolean;
}

interface StoredLearnerWallet {
  uid: string;
  email?: string;
  displayName?: string;
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  legacyMigrated: boolean;
  /** Keyed by `${roundSessionId}:${questionIndex}:${clueKey}` to prevent duplicate deductions per question */
  unlockedClues: Record<string, ClueUnlockRecord>;
  /** Keyed by idempotency eventId so the same game/exercise reward cannot double-credit */
  processedEarnEventIds: string[];
  updatedAt: string;
}

interface StarEconomyState {
  version: number;
  pricing: CluePricingConfig;
  wallets: Record<string, StoredLearnerWallet>;
  transactions: StarTransactionRecord[];
}

const VALID_EARN_ACTIVITIES: ReadonlySet<StarEarnActivity> = new Set([
  'manduka-hop',
  'chitra-match',
  'shabda-blocks',
  'smriti-cards',
  'sandhi-lab',
  'word-seek',
  'abhyasa',
  'daily-challenge',
  'pronunciation-studio',
  'wordbook',
]);

const MAX_EARN_BY_ACTIVITY: Record<StarEarnActivity, number> = {
  'manduka-hop': 3,
  'chitra-match': 3,
  'shabda-blocks': 3,
  'smriti-cards': 3,
  'sandhi-lab': 3,
  'word-seek': 3,
  abhyasa: 3,
  'daily-challenge': 3,
  'pronunciation-studio': 1,
  wordbook: 1,
};

const CLUE_KEY_RE = /^word:[a-zA-Z0-9_-]{1,64}$/;
const SESSION_ID_RE = /^[a-zA-Z0-9_-]{6,80}$/;
const UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function createDefaultPricing(): CluePricingConfig {
  return {
    defaultCost: STAR_ECONOMY_LIMITS.DEFAULT_CLUE_COST,
    perClueCosts: {},
    updatedAt: new Date().toISOString(),
    updatedBy: 'system-default',
  };
}

function createInitialState(): StarEconomyState {
  return {
    version: 1,
    pricing: createDefaultPricing(),
    wallets: {},
    transactions: [],
  };
}

/**
 * Server-authoritative, atomically persisted Star Economy & Clue Hint Store.
 *
 * Security & Atomicity guarantees:
 * - Every wallet mutation for a given UID runs inside a per-UID async mutex so concurrent
 *   requests (e.g. rapid double clicks or parallel API calls) are strictly serialized and
 *   can never spend the same stars twice or drive a balance below 0.
 * - Clue costs are always resolved on the server from developer-configured pricing; client-supplied
 *   prices or balances are never trusted.
 * - All state changes persist atomically via temp-file + renameSync.
 */
export class StarEconomyStore {
  private readonly filePath: string;
  private state: StarEconomyState;
  private readonly uidLocks = new Map<string, Promise<unknown>>();
  private readonly earnTimestampsByUid = new Map<string, number[]>();

  constructor(rootDir: string) {
    const libraryDir = path.resolve(rootDir, 'abhyasa-library');
    fs.mkdirSync(libraryDir, { recursive: true });
    this.filePath = path.join(libraryDir, 'star-economy.json');
    this.state = this.load();
  }

  private load(): StarEconomyState {
    if (!fs.existsSync(this.filePath)) {
      const initial = createInitialState();
      this.writeState(initial);
      return initial;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<StarEconomyState>;
      const defaultPricing = createDefaultPricing();
      const rawPricing = raw.pricing;
      const cleanPerClue: Record<string, number> = {};
      if (rawPricing?.perClueCosts && typeof rawPricing.perClueCosts === 'object') {
        for (const [k, v] of Object.entries(rawPricing.perClueCosts)) {
          if (CLUE_KEY_RE.test(k) && typeof v === 'number' && Number.isFinite(v)) {
            cleanPerClue[k] = Math.max(
              STAR_ECONOMY_LIMITS.MIN_CLUE_COST,
              Math.min(STAR_ECONOMY_LIMITS.MAX_CLUE_COST, Math.round(v)),
            );
          }
        }
      }
      const pricing: CluePricingConfig = {
        defaultCost:
          typeof rawPricing?.defaultCost === 'number' && Number.isFinite(rawPricing.defaultCost)
            ? Math.max(
                STAR_ECONOMY_LIMITS.MIN_CLUE_COST,
                Math.min(STAR_ECONOMY_LIMITS.MAX_CLUE_COST, Math.round(rawPricing.defaultCost)),
              )
            : defaultPricing.defaultCost,
        perClueCosts: cleanPerClue,
        updatedAt: typeof rawPricing?.updatedAt === 'string' ? rawPricing.updatedAt : defaultPricing.updatedAt,
        updatedBy: typeof rawPricing?.updatedBy === 'string' ? rawPricing.updatedBy : defaultPricing.updatedBy,
      };

      const wallets: Record<string, StoredLearnerWallet> = {};
      if (raw.wallets && typeof raw.wallets === 'object') {
        for (const [uid, w] of Object.entries(raw.wallets)) {
          if (!UID_RE.test(uid) || !w || typeof w !== 'object') continue;
          wallets[uid] = {
            uid,
            email: typeof w.email === 'string' ? w.email.slice(0, 160) : undefined,
            displayName: typeof w.displayName === 'string' ? w.displayName.slice(0, 64) : undefined,
            balance: Math.max(0, Math.round(Number(w.balance ?? 0) || 0)),
            lifetimeEarned: Math.max(0, Math.round(Number(w.lifetimeEarned ?? 0) || 0)),
            lifetimeSpent: Math.max(0, Math.round(Number(w.lifetimeSpent ?? 0) || 0)),
            legacyMigrated: Boolean(w.legacyMigrated),
            unlockedClues:
              w.unlockedClues && typeof w.unlockedClues === 'object' ? { ...w.unlockedClues } : {},
            processedEarnEventIds: Array.isArray(w.processedEarnEventIds)
              ? w.processedEarnEventIds.filter((x): x is string => typeof x === 'string').slice(-300)
              : [],
            updatedAt: typeof w.updatedAt === 'string' ? w.updatedAt : new Date().toISOString(),
          };
        }
      }

      const transactions = Array.isArray(raw.transactions) ? raw.transactions.slice(0, 5000) : [];
      return {
        version: 1,
        pricing,
        wallets,
        transactions,
      };
    } catch {
      const fallback = createInitialState();
      this.writeState(fallback);
      return fallback;
    }
  }

  private writeState(state: StarEconomyState): void {
    const tmp = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  private persist(): void {
    this.writeState(this.state);
  }

  /**
   * Per-UID async mutex serializing all mutations on a learner's star wallet.
   * Guarantees atomic read-check-modify-persist semantics under concurrent requests.
   */
  private withUidLock<T>(uid: string, task: () => Promise<T> | T): Promise<T> {
    const previous = this.uidLocks.get(uid) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const queued = previous.catch(() => undefined).then(() => gate);
    this.uidLocks.set(uid, queued);

    return previous
      .catch(() => undefined)
      .then(() => task())
      .finally(() => {
        release();
        if (this.uidLocks.get(uid) === queued) {
          this.uidLocks.delete(uid);
        }
      });
  }

  private ensureWallet(uid: string, meta?: { email?: string; displayName?: string }): StoredLearnerWallet {
    const now = new Date().toISOString();
    let wallet = this.state.wallets[uid];
    if (!wallet) {
      wallet = {
        uid,
        email: meta?.email?.slice(0, 160),
        displayName: meta?.displayName?.slice(0, 64),
        balance: 0,
        lifetimeEarned: 0,
        lifetimeSpent: 0,
        legacyMigrated: false,
        unlockedClues: {},
        processedEarnEventIds: [],
        updatedAt: now,
      };
      this.state.wallets[uid] = wallet;
    } else {
      if (meta?.email && meta.email !== wallet.email) {
        wallet.email = meta.email.slice(0, 160);
      }
      if (meta?.displayName && meta.displayName.trim() && meta.displayName !== wallet.displayName) {
        wallet.displayName = meta.displayName.trim().slice(0, 64);
      }
    }
    return wallet;
  }

  private appendTransaction(entry: Omit<StarTransactionRecord, 'id' | 'createdAt'>): StarTransactionRecord {
    const record: StarTransactionRecord = {
      id: `stx_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
      ...entry,
    };
    this.state.transactions = [record, ...this.state.transactions].slice(0, 5000);
    return record;
  }

  private toWalletSummary(wallet: StoredLearnerWallet): LearnerStarWalletSummary {
    const txCount = this.state.transactions.reduce(
      (acc, tx) => (tx.uid === wallet.uid ? acc + 1 : acc),
      0,
    );
    return {
      uid: wallet.uid,
      email: wallet.email,
      displayName: wallet.displayName,
      balance: wallet.balance,
      lifetimeEarned: wallet.lifetimeEarned,
      lifetimeSpent: wallet.lifetimeSpent,
      legacyMigrated: wallet.legacyMigrated,
      transactionCount: txCount,
      updatedAt: wallet.updatedAt,
    };
  }

  private pruneOldUnlocks(wallet: StoredLearnerWallet): void {
    const entries = Object.entries(wallet.unlockedClues);
    if (entries.length <= 200) return;
    entries.sort((a, b) => b[1].unlockedAtMs - a[1].unlockedAtMs);
    wallet.unlockedClues = Object.fromEntries(entries.slice(0, 200));
  }

  // =========================================================================
  // Public / Learner Read APIs
  // =========================================================================

  public getPricingConfig(): CluePricingConfig {
    return {
      defaultCost: this.state.pricing.defaultCost,
      perClueCosts: { ...this.state.pricing.perClueCosts },
      updatedAt: this.state.pricing.updatedAt,
      updatedBy: this.state.pricing.updatedBy,
    };
  }

  public async getLearnerWallet(
    uid: string,
    meta?: { email?: string; displayName?: string },
    limit = 30,
  ): Promise<{ wallet: LearnerStarWalletSummary; recentTransactions: StarTransactionRecord[] }> {
    return this.withUidLock(uid, () => {
      const existed = Boolean(this.state.wallets[uid]);
      const wallet = this.ensureWallet(uid, meta);
      if (!existed || meta?.email || meta?.displayName) {
        this.persist();
      }
      const recentTransactions = this.state.transactions
        .filter((tx) => tx.uid === uid)
        .slice(0, Math.max(1, Math.min(100, limit)));
      return {
        wallet: this.toWalletSummary(wallet),
        recentTransactions,
      };
    });
  }

  /**
   * One-time safe import of existing earned stars for learners who already accumulated stars
   * before the server-side star ledger was introduced.
   * Strictly idempotent: runs AT MOST once per UID when legacyMigrated === false && lifetimeEarned === 0.
   */
  public async syncLegacyInitialStars(input: {
    uid: string;
    email?: string;
    displayName?: string;
    existingStars: number;
  }): Promise<{ ok: true; migrated: boolean; wallet: LearnerStarWalletSummary }> {
    return this.withUidLock(input.uid, () => {
      const wallet = this.ensureWallet(input.uid, {
        email: input.email,
        displayName: input.displayName,
      });

      if (wallet.legacyMigrated || wallet.lifetimeEarned > 0 || wallet.lifetimeSpent > 0) {
        if (!wallet.legacyMigrated) {
          wallet.legacyMigrated = true;
          this.persist();
        }
        return { ok: true, migrated: false, wallet: this.toWalletSummary(wallet) };
      }

      const safeStars =
        typeof input.existingStars === 'number' && Number.isFinite(input.existingStars)
          ? Math.max(
              0,
              Math.min(STAR_ECONOMY_LIMITS.MAX_LEGACY_INITIAL_STARS, Math.round(input.existingStars)),
            )
          : 0;

      wallet.legacyMigrated = true;
      wallet.updatedAt = new Date().toISOString();

      if (safeStars > 0) {
        wallet.balance += safeStars;
        wallet.lifetimeEarned += safeStars;
        this.appendTransaction({
          uid: input.uid,
          type: 'legacy_sync',
          amount: safeStars,
          balanceAfter: wallet.balance,
          reason: 'Imported existing earned stars into cloud star wallet',
          activity: 'legacy-sync',
          actor: input.uid,
        });
      }

      this.persist();
      return { ok: true, migrated: safeStars > 0, wallet: this.toWalletSummary(wallet) };
    });
  }

  /**
   * Atomically credits earned stars from a legitimate ShabdaFun learning activity.
   * Deduplicated by eventId and bounded by per-activity server rules & sliding-window rate limit.
   */
  public async recordEarnedStars(input: {
    uid: string;
    email?: string;
    displayName?: string;
    activity: string;
    stars: number;
    reason: string;
    eventId: string;
  }): Promise<
    | { ok: true; duplicate: boolean; wallet: LearnerStarWalletSummary; transaction?: StarTransactionRecord }
    | { ok: false; status: number; error: string }
  > {
    if (!UID_RE.test(input.uid)) {
      return { ok: false, status: 400, error: 'Invalid learner identity.' };
    }
    if (!VALID_EARN_ACTIVITIES.has(input.activity as StarEarnActivity)) {
      return { ok: false, status: 400, error: 'Unsupported star-earning activity.' };
    }
    const activity = input.activity as StarEarnActivity;
    const maxForActivity = MAX_EARN_BY_ACTIVITY[activity];
    if (
      typeof input.stars !== 'number' ||
      !Number.isInteger(input.stars) ||
      input.stars < 1 ||
      input.stars > maxForActivity
    ) {
      return {
        ok: false,
        status: 400,
        error: `Earned stars for ${activity} must be an integer between 1 and ${maxForActivity}.`,
      };
    }

    const cleanEventId = typeof input.eventId === 'string' ? input.eventId.trim().slice(0, 96) : '';
    if (!cleanEventId || cleanEventId.length < 4) {
      return { ok: false, status: 400, error: 'A unique eventId is required to record earned stars.' };
    }

    const cleanReason =
      typeof input.reason === 'string' && input.reason.trim().length > 0
        ? input.reason.trim().slice(0, 140)
        : `Earned stars in ${activity}`;

    return this.withUidLock(input.uid, () => {
      const wallet = this.ensureWallet(input.uid, {
        email: input.email,
        displayName: input.displayName,
      });

      if (wallet.processedEarnEventIds.includes(cleanEventId)) {
        return {
          ok: true,
          duplicate: true,
          wallet: this.toWalletSummary(wallet),
        };
      }

      // Sliding-window rate limit (max 40 star-earning events per minute per UID) to prevent API abuse
      const nowMs = Date.now();
      const recent = (this.earnTimestampsByUid.get(input.uid) ?? []).filter(
        (ts) => nowMs - ts < 60_000,
      );
      if (recent.length >= 40) {
        return {
          ok: false,
          status: 429,
          error: 'Too many star reward requests. Please slow down and try again shortly.',
        };
      }
      recent.push(nowMs);
      this.earnTimestampsByUid.set(input.uid, recent);

      wallet.balance += input.stars;
      wallet.lifetimeEarned += input.stars;
      wallet.legacyMigrated = true;
      wallet.processedEarnEventIds = [...wallet.processedEarnEventIds, cleanEventId].slice(-300);
      wallet.updatedAt = new Date().toISOString();

      const tx = this.appendTransaction({
        uid: input.uid,
        type: 'earn',
        amount: input.stars,
        balanceAfter: wallet.balance,
        reason: cleanReason,
        activity,
        idempotencyKey: cleanEventId,
        actor: input.uid,
      });

      this.persist();
      return {
        ok: true,
        duplicate: false,
        wallet: this.toWalletSummary(wallet),
        transaction: tx,
      };
    });
  }

  /**
   * Atomically unlocks a Manduka's Pond Sanskrit clue for the authenticated learner.
   * - Uses ONLY server-configured pricing (never trusts frontend cost or balance).
   * - Serialized per UID to prevent concurrent double-spending or negative balances.
   * - Idempotent per (roundSessionId, questionIndex, clueKey) so repeated clicks or replays
   *   for the same question NEVER deduct stars a second time.
   * - Does NOT unlock other questions automatically.
   */
  public async unlockClue(input: {
    uid: string;
    email?: string;
    displayName?: string;
    clueKey: string;
    roundSessionId: string;
    questionIndex: number;
    wordLabel?: string;
  }): Promise<
    | UnlockClueSuccessResponse
    | UnlockClueInsufficientResponse
    | { ok: false; status: 400; code: string; error: string }
  > {
    const clueKey = typeof input.clueKey === 'string' ? input.clueKey.trim() : '';
    const roundSessionId = typeof input.roundSessionId === 'string' ? input.roundSessionId.trim() : '';
    const questionIndex = input.questionIndex;

    if (!UID_RE.test(input.uid)) {
      return { ok: false, status: 400, code: 'INVALID_UID', error: 'Invalid learner identity.' };
    }
    if (!CLUE_KEY_RE.test(clueKey)) {
      return { ok: false, status: 400, code: 'INVALID_CLUE_KEY', error: 'Invalid Sanskrit clue identifier.' };
    }
    if (!SESSION_ID_RE.test(roundSessionId)) {
      return { ok: false, status: 400, code: 'INVALID_SESSION', error: 'Invalid game round session ID.' };
    }
    if (
      typeof questionIndex !== 'number' ||
      !Number.isInteger(questionIndex) ||
      questionIndex < 0 ||
      questionIndex > 50
    ) {
      return { ok: false, status: 400, code: 'INVALID_QUESTION', error: 'Invalid question index.' };
    }

    const cleanLabel =
      typeof input.wordLabel === 'string' && input.wordLabel.trim().length > 0
        ? input.wordLabel.trim().slice(0, 80)
        : clueKey.replace(/^word:/, '');

    const unlockKey = `${roundSessionId}:${questionIndex}:${clueKey}`;

    return this.withUidLock(input.uid, () => {
      const wallet = this.ensureWallet(input.uid, {
        email: input.email,
        displayName: input.displayName,
      });

      // If this exact question's clue was already unlocked (and not refunded), allow free replay!
      const existingUnlock = wallet.unlockedClues[unlockKey];
      if (existingUnlock && !existingUnlock.refunded) {
        return {
          ok: true as const,
          alreadyUnlocked: true,
          costCharged: 0,
          balance: wallet.balance,
          lifetimeEarned: wallet.lifetimeEarned,
          lifetimeSpent: wallet.lifetimeSpent,
          unlockReceiptId: existingUnlock.receiptId,
        };
      }

      // Resolve authoritative star price on the server
      const { cost } = resolveEffectiveClueCost(this.state.pricing, clueKey);

      if (cost > 0 && wallet.balance < cost) {
        const shortfall = cost - wallet.balance;
        return {
          ok: false as const,
          code: 'INSUFFICIENT_STARS' as const,
          error: `You need ${shortfall} more ⭐ to unlock this clue.`,
          required: cost,
          balance: wallet.balance,
          shortfall,
        };
      }

      const nextBalance = wallet.balance - cost;
      if (nextBalance < 0) {
        return {
          ok: false as const,
          code: 'INSUFFICIENT_STARS' as const,
          error: `You need ${cost - wallet.balance} more ⭐ to unlock this clue.`,
          required: cost,
          balance: wallet.balance,
          shortfall: Math.max(1, cost - wallet.balance),
        };
      }

      const receiptId = `rcpt_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
      wallet.balance = nextBalance;
      wallet.lifetimeSpent += cost;
      wallet.updatedAt = new Date().toISOString();
      wallet.unlockedClues[unlockKey] = {
        unlockKey,
        receiptId,
        clueKey,
        roundSessionId,
        questionIndex,
        costPaid: cost,
        unlockedAtMs: Date.now(),
        refunded: false,
      };
      this.pruneOldUnlocks(wallet);

      const tx = this.appendTransaction({
        uid: input.uid,
        type: 'spend_clue',
        amount: cost > 0 ? -cost : 0,
        balanceAfter: wallet.balance,
        reason:
          cost === 0
            ? `Unlocked free Sanskrit clue for ${cleanLabel}`
            : `Unlocked Sanskrit clue for ${cleanLabel}`,
        activity: 'manduka-hop',
        clueKey,
        roundSessionId,
        questionIndex,
        unlockReceiptId: receiptId,
        idempotencyKey: unlockKey,
        actor: input.uid,
      });

      this.persist();
      return {
        ok: true as const,
        alreadyUnlocked: false,
        costCharged: cost,
        balance: wallet.balance,
        lifetimeEarned: wallet.lifetimeEarned,
        lifetimeSpent: wallet.lifetimeSpent,
        unlockReceiptId: receiptId,
        transaction: tx,
      };
    });
  }

  /**
   * Automatic safety refund if clue playback failed to start immediately after an unlock.
   * Strictly bound to the exact unlockReceiptId owned by this UID, refundable only once within 30s.
   */
  public async refundFailedCluePlayback(input: {
    uid: string;
    unlockReceiptId: string;
    reason?: string;
  }): Promise<
    | { ok: true; refundedAmount: number; balance: number; transaction?: StarTransactionRecord }
    | { ok: false; status: number; error: string }
  > {
    const receiptId = typeof input.unlockReceiptId === 'string' ? input.unlockReceiptId.trim() : '';
    if (!UID_RE.test(input.uid) || !receiptId || receiptId.length > 80) {
      return { ok: false, status: 400, error: 'Invalid refund receipt.' };
    }

    return this.withUidLock(input.uid, () => {
      const wallet = this.state.wallets[input.uid];
      if (!wallet) {
        return { ok: false, status: 404, error: 'Wallet not found.' };
      }
      const match = Object.values(wallet.unlockedClues).find((u) => u.receiptId === receiptId);
      if (!match) {
        return { ok: false, status: 404, error: 'Unlock receipt not found for this account.' };
      }
      if (match.refunded) {
        return { ok: true, refundedAmount: 0, balance: wallet.balance };
      }
      if (Date.now() - match.unlockedAtMs > STAR_ECONOMY_LIMITS.REFUND_WINDOW_MS) {
        return { ok: false, status: 409, error: 'Refund window has expired for this clue unlock.' };
      }

      match.refunded = true;
      const refundAmount = Math.max(0, match.costPaid);
      if (refundAmount === 0) {
        this.persist();
        return { ok: true, refundedAmount: 0, balance: wallet.balance };
      }

      wallet.balance += refundAmount;
      wallet.lifetimeSpent = Math.max(0, wallet.lifetimeSpent - refundAmount);
      wallet.updatedAt = new Date().toISOString();

      const tx = this.appendTransaction({
        uid: input.uid,
        type: 'refund_clue',
        amount: refundAmount,
        balanceAfter: wallet.balance,
        reason: input.reason?.trim().slice(0, 140) || 'Refunded clue stars because audio playback could not start',
        activity: 'manduka-hop',
        clueKey: match.clueKey,
        roundSessionId: match.roundSessionId,
        questionIndex: match.questionIndex,
        unlockReceiptId: receiptId,
        actor: input.uid,
      });

      this.persist();
      return {
        ok: true,
        refundedAmount: refundAmount,
        balance: wallet.balance,
        transaction: tx,
      };
    });
  }

  // =========================================================================
  // Developer-Only Management APIs (Strictly gated behind requireAdminAuth)
  // =========================================================================

  public updatePricingConfig(
    payload: unknown,
    actorEmail: string,
  ): { ok: true; pricing: CluePricingConfig } | { ok: false; status: number; error: string } {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, status: 400, error: 'Invalid clue pricing payload.' };
    }
    const obj = payload as Record<string, unknown>;
    const nextPricing: CluePricingConfig = {
      defaultCost: this.state.pricing.defaultCost,
      perClueCosts: { ...this.state.pricing.perClueCosts },
      updatedAt: new Date().toISOString(),
      updatedBy: actorEmail,
    };

    if (obj.defaultCost !== undefined) {
      if (
        typeof obj.defaultCost !== 'number' ||
        !Number.isInteger(obj.defaultCost) ||
        obj.defaultCost < STAR_ECONOMY_LIMITS.MIN_CLUE_COST ||
        obj.defaultCost > STAR_ECONOMY_LIMITS.MAX_CLUE_COST
      ) {
        return {
          ok: false,
          status: 400,
          error: `Default star cost must be a whole number between ${STAR_ECONOMY_LIMITS.MIN_CLUE_COST} and ${STAR_ECONOMY_LIMITS.MAX_CLUE_COST}.`,
        };
      }
      nextPricing.defaultCost = obj.defaultCost;
    }

    if (obj.clearAllOverrides === true) {
      nextPricing.perClueCosts = {};
    }

    // Single clue update shortcut: { clueKey: 'word:gajah', clueCost: 0 | 3 | null }
    if (obj.clueKey !== undefined) {
      if (typeof obj.clueKey !== 'string' || !CLUE_KEY_RE.test(obj.clueKey.trim())) {
        return { ok: false, status: 400, error: 'Invalid clueKey format.' };
      }
      const key = obj.clueKey.trim();
      if (obj.clueCost === null) {
        delete nextPricing.perClueCosts[key];
      } else if (
        typeof obj.clueCost === 'number' &&
        Number.isInteger(obj.clueCost) &&
        obj.clueCost >= STAR_ECONOMY_LIMITS.MIN_CLUE_COST &&
        obj.clueCost <= STAR_ECONOMY_LIMITS.MAX_CLUE_COST
      ) {
        nextPricing.perClueCosts[key] = obj.clueCost;
      } else {
        return {
          ok: false,
          status: 400,
          error: `Clue star cost must be null (use default) or a whole number between ${STAR_ECONOMY_LIMITS.MIN_CLUE_COST} and ${STAR_ECONOMY_LIMITS.MAX_CLUE_COST}.`,
        };
      }
    }

    // Optional batch map update: { perClueCosts: Record<string, number> }
    if (obj.perClueCosts !== undefined) {
      if (!obj.perClueCosts || typeof obj.perClueCosts !== 'object' || Array.isArray(obj.perClueCosts)) {
        return { ok: false, status: 400, error: 'perClueCosts must be an object mapping clue keys to star costs.' };
      }
      const entries = Object.entries(obj.perClueCosts as Record<string, unknown>);
      if (entries.length > 600) {
        return { ok: false, status: 400, error: 'Too many per-clue overrides.' };
      }
      const replaced: Record<string, number> = {};
      for (const [k, v] of entries) {
        if (!CLUE_KEY_RE.test(k)) {
          return { ok: false, status: 400, error: `Invalid clueKey "${k}".` };
        }
        if (
          typeof v !== 'number' ||
          !Number.isInteger(v) ||
          v < STAR_ECONOMY_LIMITS.MIN_CLUE_COST ||
          v > STAR_ECONOMY_LIMITS.MAX_CLUE_COST
        ) {
          return {
            ok: false,
            status: 400,
            error: `Invalid star cost for "${k}". Must be an integer between 0 and ${STAR_ECONOMY_LIMITS.MAX_CLUE_COST}.`,
          };
        }
        replaced[k] = v;
      }
      nextPricing.perClueCosts = replaced;
    }

    this.state.pricing = nextPricing;
    this.persist();
    return { ok: true, pricing: this.getPricingConfig() };
  }

  public listLearnerWallets(): LearnerStarWalletSummary[] {
    return Object.values(this.state.wallets)
      .map((w) => this.toWalletSummary(w))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getLearnerTransactionsForDeveloper(
    uid: string,
    limit = 100,
  ): { ok: true; wallet: LearnerStarWalletSummary; transactions: StarTransactionRecord[] } | { ok: false; status: number; error: string } {
    if (!UID_RE.test(uid)) {
      return { ok: false, status: 400, error: 'Invalid learner UID.' };
    }
    const wallet = this.state.wallets[uid];
    if (!wallet) {
      return { ok: false, status: 404, error: 'Learner star wallet not found.' };
    }
    const transactions = this.state.transactions
      .filter((tx) => tx.uid === uid)
      .slice(0, Math.max(1, Math.min(250, limit)));
    return {
      ok: true,
      wallet: this.toWalletSummary(wallet),
      transactions,
    };
  }

  /**
   * Developer-only manual balance adjustment (add or deduct stars) for an individual learner.
   * Atomically serialized per UID, never permits a negative balance, and records an audit transaction.
   */
  public async adjustLearnerBalance(input: {
    targetUid: string;
    delta: number;
    reason: string;
    actorEmail: string;
    displayName?: string;
    email?: string;
  }): Promise<
    | { ok: true; wallet: LearnerStarWalletSummary; transaction: StarTransactionRecord }
    | { ok: false; status: number; error: string }
  > {
    const targetUid = typeof input.targetUid === 'string' ? input.targetUid.trim() : '';
    if (!UID_RE.test(targetUid)) {
      return { ok: false, status: 400, error: 'Invalid target learner UID.' };
    }
    if (
      typeof input.delta !== 'number' ||
      !Number.isInteger(input.delta) ||
      input.delta === 0 ||
      Math.abs(input.delta) > STAR_ECONOMY_LIMITS.MAX_DEV_ADJUST_DELTA
    ) {
      return {
        ok: false,
        status: 400,
        error: `Star adjustment must be a non-zero whole number between -${STAR_ECONOMY_LIMITS.MAX_DEV_ADJUST_DELTA} and +${STAR_ECONOMY_LIMITS.MAX_DEV_ADJUST_DELTA}.`,
      };
    }
    const cleanReason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 180) : '';
    if (cleanReason.length < 2) {
      return { ok: false, status: 400, error: 'Please provide a short reason for this star adjustment.' };
    }

    return this.withUidLock(targetUid, () => {
      const wallet = this.ensureWallet(targetUid, {
        displayName: input.displayName,
        email: input.email,
      });

      const nextBalance = wallet.balance + input.delta;
      if (nextBalance < 0) {
        return {
          ok: false,
          status: 409,
          error: `Cannot deduct ${Math.abs(input.delta)} ⭐ — learner only has ${wallet.balance} ⭐ available (balance cannot go below 0).`,
        };
      }

      wallet.balance = nextBalance;
      if (input.delta > 0) {
        wallet.lifetimeEarned += input.delta;
      } else {
        wallet.lifetimeSpent += Math.abs(input.delta);
      }
      wallet.updatedAt = new Date().toISOString();

      const tx = this.appendTransaction({
        uid: targetUid,
        type: 'dev_adjust',
        amount: input.delta,
        balanceAfter: wallet.balance,
        reason: `Developer adjustment: ${cleanReason}`,
        activity: 'developer-adjustment',
        actor: input.actorEmail,
      });

      this.persist();
      return {
        ok: true,
        wallet: this.toWalletSummary(wallet),
        transaction: tx,
      };
    });
  }
}
