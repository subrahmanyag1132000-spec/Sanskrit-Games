import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLearnerAuth } from './LearnerAuthContext';
import {
  fetchCloudStarWallet,
  reconcileStarWallets,
  saveCloudStarWalletTransaction,
  subscribeCloudStarWallet,
  type CloudStarWalletRecord,
} from '../services/learnerCloudService';
import {
  resolveEffectiveClueCost,
  STAR_ECONOMY_LIMITS,
  type CluePricingConfig,
  type LearnerStarWalletSummary,
  type StarEarnActivity,
  type StarTransactionRecord,
  type StarWalletResponse,
  type UnlockClueInsufficientResponse,
  type UnlockClueRequest,
  type UnlockClueSuccessResponse,
} from '../../shared/starEconomyTypes';

export type UnlockClueOutcome =
  | UnlockClueSuccessResponse
  | UnlockClueInsufficientResponse
  | {
      ok: false;
      code: string;
      error: string;
    };

interface StarEconomyContextValue {
  pricing: CluePricingConfig;
  wallet: LearnerStarWalletSummary | null;
  recentTransactions: StarTransactionRecord[];
  walletLoaded: boolean;
  /** True once Firestore /users/{uid}/progress/starWallet has been read & reconciled so ephemeral container resets can never overwrite stars. */
  cloudWalletAuthoritative: boolean;
  isSignedIn: boolean;
  getClueCost: (clueKey: string) => { cost: number; isCustom: boolean };
  refreshPricing: () => Promise<void>;
  refreshWallet: () => Promise<LearnerStarWalletSummary | null>;
  syncLegacyStarsOnce: (existingStars: number) => Promise<LearnerStarWalletSummary | null>;
  recordEarnedStars: (input: {
    activity: StarEarnActivity;
    stars: number;
    reason: string;
    eventId: string;
  }) => Promise<LearnerStarWalletSummary | null>;
  unlockClue: (input: UnlockClueRequest) => Promise<UnlockClueOutcome>;
  refundClue: (unlockReceiptId: string, reason?: string) => Promise<number | null>;
  applyPricingUpdate: (next: CluePricingConfig) => void;
  applyWalletUpdate: (next: LearnerStarWalletSummary) => void;
}

const DEFAULT_PRICING: CluePricingConfig = {
  defaultCost: STAR_ECONOMY_LIMITS.DEFAULT_CLUE_COST,
  perClueCosts: {},
  updatedAt: '',
  updatedBy: 'system',
};

function cloudRecordToSummary(
  rec: CloudStarWalletRecord,
  meta: { email?: string; displayName?: string },
): LearnerStarWalletSummary {
  return {
    uid: rec.uid,
    email: meta.email,
    displayName: meta.displayName,
    balance: rec.balance,
    lifetimeEarned: rec.lifetimeEarned,
    lifetimeSpent: rec.lifetimeSpent,
    legacyMigrated: rec.legacyMigrated,
    transactionCount: rec.transactionCount,
    updatedAt: rec.updatedAtIso,
  };
}

const StarEconomyContext = createContext<StarEconomyContextValue | null>(null);

export const StarEconomyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, profile } = useLearnerAuth();

  const [pricing, setPricing] = useState<CluePricingConfig>(DEFAULT_PRICING);
  const [wallet, setWallet] = useState<LearnerStarWalletSummary | null>(null);
  const [recentTransactions, setRecentTransactions] = useState<StarTransactionRecord[]>([]);
  const [walletLoaded, setWalletLoaded] = useState<boolean>(false);
  const [cloudWalletAuthoritative, setCloudWalletAuthoritative] = useState<boolean>(false);

  const activeUidRef = useRef<string | null>(null);
  const legacySyncInFlightRef = useRef<string | null>(null);
  const profileUidRef = useRef<string | null>(null);
  const cloudWalletRef = useRef<CloudStarWalletRecord | null>(null);

  useEffect(() => {
    profileUidRef.current = profile?.uid ?? null;
  }, [profile?.uid]);

  const displayName = useMemo(
    () => (profile?.nickname || firebaseUser?.displayName || '').trim().slice(0, 64),
    [profile?.nickname, firebaseUser?.displayName],
  );

  const persistWalletToFirestore = useCallback(
    async (
      uid: string,
      summary: LearnerStarWalletSummary,
      explicitSpendOrAdjust = false,
    ): Promise<CloudStarWalletRecord | null> => {
      if (!firebaseUser?.emailVerified || profileUidRef.current !== uid) {
        return null;
      }
      try {
        const saved = await saveCloudStarWalletTransaction(uid, {
          balance: summary.balance,
          lifetimeEarned: summary.lifetimeEarned,
          lifetimeSpent: summary.lifetimeSpent,
          legacyMigrated: summary.legacyMigrated,
          transactionCount: summary.transactionCount,
          explicitSpendOrAdjust,
        });
        cloudWalletRef.current = saved;
        return saved;
      } catch (err) {
        console.error('[StarEconomy] Could not persist star wallet to Firestore:', err);
        return null;
      }
    },
    [firebaseUser?.emailVerified],
  );

  const refreshPricing = useCallback(async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 10_000) : null;
    try {
      const res = await fetch('/api/stars/config', {
        cache: 'no-store',
        signal: controller?.signal,
      });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<CluePricingConfig> & {
        pricing?: CluePricingConfig;
      };
      const resolved: CluePricingConfig | null = data.pricing
        ? data.pricing
        : typeof data.defaultCost === 'number' && data.perClueCosts
          ? {
              defaultCost: data.defaultCost,
              perClueCosts: data.perClueCosts,
              updatedAt: data.updatedAt ?? '',
              updatedBy: data.updatedBy ?? 'system',
            }
          : null;
      if (resolved) {
        setPricing(resolved);
      }
    } catch {
      // Offline/transient failure: keep last known pricing
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  }, []);

  const getBearerHeader = useCallback(async (): Promise<Record<string, string> | null> => {
    if (!firebaseUser) return null;
    try {
      const token = await firebaseUser.getIdToken();
      if (!token) return null;
      return { Authorization: `Bearer ${token}` };
    } catch {
      return null;
    }
  }, [firebaseUser]);

  /**
   * Re-hydrates the ephemeral server container wallet when a Cloud Run restart
   * resets abhyasa-library/star-economy.json to 0, restoring the authoritative
   * Firestore balance without ever letting 0 overwrite learner stars.
   */
  const rehydrateServerWalletFromCloud = useCallback(
    async (
      headers: Record<string, string>,
      cloudBalance: number,
    ): Promise<LearnerStarWalletSummary | null> => {
      if (cloudBalance <= 0) return null;
      try {
        const res = await fetch('/api/stars/sync-initial', {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            existingStars: cloudBalance,
            displayName,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          wallet?: LearnerStarWalletSummary;
          pricing?: CluePricingConfig;
        };
        if (data.pricing) {
          setPricing(data.pricing);
        }
        return data.wallet ?? null;
      } catch {
        return null;
      }
    },
    [displayName],
  );

  const refreshWallet = useCallback(async (): Promise<LearnerStarWalletSummary | null> => {
    const uid = firebaseUser?.uid ?? null;
    if (!uid) {
      setWallet(null);
      setRecentTransactions([]);
      setWalletLoaded(false);
      setCloudWalletAuthoritative(false);
      cloudWalletRef.current = null;
      return null;
    }

    const meta = {
      email: firebaseUser?.email ?? undefined,
      displayName: displayName || undefined,
    };

    const headers = await getBearerHeader();

    // Fetch Firestore permanent star wallet and server wallet in parallel
    let cloudDoc: CloudStarWalletRecord | null = null;
    let cloudReadOk = false;
    if (firebaseUser?.emailVerified) {
      try {
        cloudDoc = await fetchCloudStarWallet(uid);
        cloudReadOk = true;
        cloudWalletRef.current = cloudDoc;
      } catch (err) {
        console.warn('[StarEconomy] Could not read Firestore starWallet:', err);
      }
    }

    let serverData: StarWalletResponse | null = null;
    if (headers) {
      try {
        const query = displayName ? `?displayName=${encodeURIComponent(displayName)}` : '';
        const res = await fetch(`/api/stars/wallet${query}`, {
          method: 'GET',
          headers,
          cache: 'no-store',
        });
        if (res.ok) {
          serverData = (await res.json()) as StarWalletResponse;
        }
      } catch {
        // Server unavailable — Firestore still serves authoritative balance
      }
    }

    if (activeUidRef.current !== uid) return null;

    if (serverData?.pricing) {
      setPricing(serverData.pricing);
    }
    if (serverData?.recentTransactions) {
      setRecentTransactions(serverData.recentTransactions);
    }

    // Reconcile Firestore (permanent) vs Server container file (ephemeral across Cloud Run restarts)
    if (cloudDoc) {
      const serverWallet = serverData?.wallet;
      const serverWasWiped =
        !serverWallet ||
        (serverWallet.balance < cloudDoc.balance &&
          serverWallet.lifetimeSpent <= cloudDoc.lifetimeSpent &&
          serverWallet.lifetimeEarned < cloudDoc.lifetimeEarned);

      if (serverWasWiped && headers && cloudDoc.balance > 0) {
        // Automatically restore server container wallet from Firestore!
        void rehydrateServerWalletFromCloud(headers, cloudDoc.balance);
      }

      const reconciled = serverWallet
        ? reconcileStarWallets(cloudDoc, {
            uid,
            balance: serverWallet.balance,
            lifetimeEarned: serverWallet.lifetimeEarned,
            lifetimeSpent: serverWallet.lifetimeSpent,
            legacyMigrated: serverWallet.legacyMigrated,
            transactionCount: serverWallet.transactionCount,
          })
        : cloudDoc;

      const summary = cloudRecordToSummary(reconciled, meta);
      setWallet(summary);
      setWalletLoaded(true);
      setCloudWalletAuthoritative(true);

      // If server had strictly newer earned stars than Firestore, persist them to Firestore now
      if (
        serverWallet &&
        (reconciled.balance > cloudDoc.balance || reconciled.lifetimeEarned > cloudDoc.lifetimeEarned)
      ) {
        void persistWalletToFirestore(uid, summary, false);
      }
      return summary;
    }

    // No Firestore starWallet doc yet — fall back to server wallet (if non-empty) and persist to Firestore
    if (serverData?.wallet) {
      setWallet(serverData.wallet);
      setWalletLoaded(true);
      setCloudWalletAuthoritative(cloudReadOk && serverData.wallet.legacyMigrated);
      if (
        cloudReadOk &&
        (serverData.wallet.balance > 0 ||
          serverData.wallet.lifetimeEarned > 0 ||
          serverData.wallet.legacyMigrated)
      ) {
        void persistWalletToFirestore(uid, serverData.wallet, false);
      }
      return serverData.wallet;
    }

    if (cloudReadOk) {
      setWalletLoaded(true);
    }
    return null;
  }, [
    firebaseUser?.uid,
    firebaseUser?.email,
    firebaseUser?.emailVerified,
    displayName,
    getBearerHeader,
    rehydrateServerWalletFromCloud,
    persistWalletToFirestore,
  ]);

  // Initial public pricing load
  useEffect(() => {
    void refreshPricing();
  }, [refreshPricing]);

  // Sync wallet whenever signed-in UID or profile readiness changes
  useEffect(() => {
    const uid = firebaseUser?.uid ?? null;
    activeUidRef.current = uid;
    legacySyncInFlightRef.current = null;

    if (!uid) {
      setWallet(null);
      setRecentTransactions([]);
      setWalletLoaded(false);
      setCloudWalletAuthoritative(false);
      cloudWalletRef.current = null;
      return;
    }

    setWalletLoaded(false);
    void refreshWallet();
  }, [firebaseUser?.uid, profile?.uid, refreshWallet]);

  // Real-time Firestore starWallet subscription for instant cross-device sync
  useEffect(() => {
    if (!firebaseUser?.uid || !firebaseUser.emailVerified || !profile?.uid) return;
    const uid = firebaseUser.uid;
    const unsub = subscribeCloudStarWallet(
      uid,
      (remote) => {
        if (!remote || activeUidRef.current !== uid) return;
        cloudWalletRef.current = remote;
        setWallet(
          cloudRecordToSummary(remote, {
            email: firebaseUser.email ?? undefined,
            displayName: displayName || undefined,
          }),
        );
        setWalletLoaded(true);
        setCloudWalletAuthoritative(true);
      },
      (err) => {
        console.warn('[StarEconomy] Cloud starWallet listener error:', err);
      },
    );
    return unsub;
  }, [firebaseUser?.uid, firebaseUser?.email, firebaseUser?.emailVerified, profile?.uid, displayName]);

  // Keep balance and clue pricing fresh across devices / tabs / developer updates
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleFocus = () => {
      void refreshPricing();
      if (firebaseUser?.uid) {
        void refreshWallet();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleFocus();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [firebaseUser?.uid, refreshPricing, refreshWallet]);

  const syncLegacyStarsOnce = useCallback(
    async (existingStars: number): Promise<LearnerStarWalletSummary | null> => {
      const uid = firebaseUser?.uid ?? null;
      if (!uid) return null;
      const cleanStars = Math.max(0, Math.floor(existingStars));
      if (cleanStars <= 0) return wallet;
      if (wallet?.legacyMigrated && wallet.balance >= cleanStars) return wallet;
      if (legacySyncInFlightRef.current === uid) return wallet;

      const headers = await getBearerHeader();
      legacySyncInFlightRef.current = uid;
      try {
        let nextWallet: LearnerStarWalletSummary | null = null;
        if (headers) {
          const res = await fetch('/api/stars/sync-initial', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              existingStars: cleanStars,
              displayName,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              wallet?: LearnerStarWalletSummary;
              pricing?: CluePricingConfig;
            };
            if (data.pricing) setPricing(data.pricing);
            if (data.wallet) nextWallet = data.wallet;
          }
        }

        if (activeUidRef.current !== uid) return null;

        const targetSummary: LearnerStarWalletSummary = nextWallet
          ? {
              ...nextWallet,
              balance: Math.max(nextWallet.balance, cleanStars),
              lifetimeEarned: Math.max(nextWallet.lifetimeEarned, cleanStars),
              legacyMigrated: true,
            }
          : {
              uid,
              email: firebaseUser?.email ?? undefined,
              displayName: displayName || undefined,
              balance: cleanStars,
              lifetimeEarned: cleanStars,
              lifetimeSpent: wallet?.lifetimeSpent ?? 0,
              legacyMigrated: true,
              transactionCount: (wallet?.transactionCount ?? 0) + 1,
              updatedAt: new Date().toISOString(),
            };

        const savedCloud = await persistWalletToFirestore(uid, targetSummary, false);
        const finalSummary = savedCloud
          ? cloudRecordToSummary(savedCloud, {
              email: firebaseUser?.email ?? undefined,
              displayName: displayName || undefined,
            })
          : targetSummary;

        setWallet(finalSummary);
        setWalletLoaded(true);
        setCloudWalletAuthoritative(Boolean(savedCloud));
        return finalSummary;
      } catch {
        return null;
      } finally {
        if (legacySyncInFlightRef.current === uid) {
          legacySyncInFlightRef.current = null;
        }
      }
    },
    [firebaseUser?.uid, firebaseUser?.email, wallet, displayName, getBearerHeader, persistWalletToFirestore],
  );

  const recordEarnedStars = useCallback(
    async (input: {
      activity: StarEarnActivity;
      stars: number;
      reason: string;
      eventId: string;
    }): Promise<LearnerStarWalletSummary | null> => {
      const uid = firebaseUser?.uid ?? null;
      if (!uid) return null;
      const cleanStars = Math.floor(input.stars);
      if (cleanStars <= 0) return wallet;

      const headers = await getBearerHeader();
      const baseBalance = Math.max(wallet?.balance ?? 0, cloudWalletRef.current?.balance ?? 0);
      const baseEarned = Math.max(
        wallet?.lifetimeEarned ?? 0,
        cloudWalletRef.current?.lifetimeEarned ?? 0,
      );
      const baseSpent = Math.max(
        wallet?.lifetimeSpent ?? 0,
        cloudWalletRef.current?.lifetimeSpent ?? 0,
      );
      const baseTxCount = Math.max(
        wallet?.transactionCount ?? 0,
        cloudWalletRef.current?.transactionCount ?? 0,
      );

      let serverWallet: LearnerStarWalletSummary | null = null;
      let serverTx: StarTransactionRecord | null = null;

      if (headers) {
        try {
          // If server restarted while client already knew a higher Firestore balance, re-hydrate server first
          if (baseBalance > 0 && wallet && !wallet.legacyMigrated) {
            await rehydrateServerWalletFromCloud(headers, baseBalance);
          }

          const res = await fetch('/api/stars/earn', {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              activity: input.activity,
              stars: cleanStars,
              reason: input.reason,
              eventId: input.eventId,
              displayName,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              ok?: boolean;
              wallet?: LearnerStarWalletSummary;
              transaction?: StarTransactionRecord;
            };
            serverWallet = data.wallet ?? null;
            serverTx = data.transaction ?? null;
          }
        } catch {
          // Still persist permanently to Firestore even if Express star endpoint is momentarily unreachable
        }
      }

      if (activeUidRef.current !== uid) return null;

      // Never allow a freshly restarted server container (balance=cleanStars) to drop existing cloud balance!
      const mergedSummary: LearnerStarWalletSummary = {
        uid,
        email: firebaseUser?.email ?? undefined,
        displayName: displayName || undefined,
        balance: Math.max(baseBalance + cleanStars, serverWallet?.balance ?? 0),
        lifetimeEarned: Math.max(baseEarned + cleanStars, serverWallet?.lifetimeEarned ?? 0),
        lifetimeSpent: Math.max(baseSpent, serverWallet?.lifetimeSpent ?? 0),
        legacyMigrated: true,
        transactionCount: Math.max(baseTxCount + 1, serverWallet?.transactionCount ?? 0),
        updatedAt: new Date().toISOString(),
      };

      const savedCloud = await persistWalletToFirestore(uid, mergedSummary, false);
      const finalSummary = savedCloud
        ? cloudRecordToSummary(savedCloud, {
            email: firebaseUser?.email ?? undefined,
            displayName: displayName || undefined,
          })
        : mergedSummary;

      setWallet(finalSummary);
      setWalletLoaded(true);
      if (savedCloud) {
        setCloudWalletAuthoritative(true);
      }
      if (serverTx) {
        setRecentTransactions((prev) =>
          [serverTx!, ...prev.filter((t) => t.id !== serverTx!.id)].slice(0, 40),
        );
      }
      return finalSummary;
    },
    [
      firebaseUser?.uid,
      firebaseUser?.email,
      wallet,
      displayName,
      getBearerHeader,
      rehydrateServerWalletFromCloud,
      persistWalletToFirestore,
    ],
  );

  const unlockClue = useCallback(
    async (input: UnlockClueRequest): Promise<UnlockClueOutcome> => {
      const uid = firebaseUser?.uid ?? null;
      if (!uid) {
        return {
          ok: false,
          code: 'AUTH_REQUIRED',
          error: 'Please sign in with Google to use stars for Sanskrit clues.',
        };
      }

      const headers = await getBearerHeader();
      if (!headers) {
        return {
          ok: false,
          code: 'AUTH_REQUIRED',
          error: 'Could not verify your sign-in session. Please sign in again.',
        };
      }

      try {
        // Ensure server wallet has the authoritative Firestore balance before spending stars (guards against container restart)
        const authoritativeBalance = Math.max(
          wallet?.balance ?? 0,
          cloudWalletRef.current?.balance ?? 0,
        );
        if (authoritativeBalance > 0) {
          await rehydrateServerWalletFromCloud(headers, authoritativeBalance);
        }

        const res = await fetch('/api/stars/unlock-clue', {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...input,
            displayName,
          }),
        });

        const payload = (await res.json().catch(() => null)) as
          | UnlockClueSuccessResponse
          | UnlockClueInsufficientResponse
          | { error?: string; code?: string }
          | null;

        if (res.status === 409 && payload && 'code' in payload && payload.code === 'INSUFFICIENT_STARS') {
          const insufficient = payload as UnlockClueInsufficientResponse;
          return insufficient;
        }

        if (!res.ok || !payload || !('ok' in payload) || payload.ok !== true) {
          return {
            ok: false,
            code: (payload && 'code' in payload && typeof payload.code === 'string' && payload.code) || 'UNLOCK_FAILED',
            error:
              (payload && 'error' in payload && typeof payload.error === 'string' && payload.error) ||
              'Could not unlock the Sanskrit clue right now. No stars were charged.',
          };
        }

        const success = payload as UnlockClueSuccessResponse;
        if (activeUidRef.current === uid) {
          const nextSummary: LearnerStarWalletSummary = {
            uid,
            email: firebaseUser?.email ?? undefined,
            displayName: displayName || undefined,
            balance: success.balance,
            lifetimeEarned: Math.max(
              success.lifetimeEarned,
              cloudWalletRef.current?.lifetimeEarned ?? 0,
            ),
            lifetimeSpent: Math.max(
              success.lifetimeSpent,
              (cloudWalletRef.current?.lifetimeSpent ?? 0) + (success.costCharged || 0),
            ),
            legacyMigrated: true,
            transactionCount:
              (wallet?.transactionCount ?? cloudWalletRef.current?.transactionCount ?? 0) +
              (success.transaction ? 1 : 0),
            updatedAt: new Date().toISOString(),
          };
          setWallet(nextSummary);
          setWalletLoaded(true);
          if (success.transaction) {
            setRecentTransactions((prev) =>
              [success.transaction!, ...prev.filter((t) => t.id !== success.transaction!.id)].slice(0, 40),
            );
          }
          // Permanently persist the spent clue deduction to Firestore
          const savedCloud = await persistWalletToFirestore(uid, nextSummary, true);
          if (savedCloud) {
            setCloudWalletAuthoritative(true);
          }
        }
        return success;
      } catch {
        return {
          ok: false,
          code: 'NETWORK_ERROR',
          error: 'Could not reach ShabdaFun right now. No stars were charged.',
        };
      }
    },
    [
      firebaseUser,
      wallet,
      displayName,
      getBearerHeader,
      rehydrateServerWalletFromCloud,
      persistWalletToFirestore,
    ],
  );

  const refundClue = useCallback(
    async (unlockReceiptId: string, reason?: string): Promise<number | null> => {
      const uid = firebaseUser?.uid ?? null;
      if (!uid || !unlockReceiptId) return null;

      const headers = await getBearerHeader();
      if (!headers) return null;

      try {
        const res = await fetch('/api/stars/refund-clue', {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ unlockReceiptId, reason }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          ok?: boolean;
          balance?: number;
          transaction?: StarTransactionRecord;
        };
        if (activeUidRef.current === uid && typeof data.balance === 'number') {
          const updatedSummary: LearnerStarWalletSummary = {
            uid,
            email: firebaseUser?.email ?? undefined,
            displayName: displayName || undefined,
            balance: data.balance,
            lifetimeEarned: wallet?.lifetimeEarned ?? data.balance,
            lifetimeSpent: Math.max(0, (wallet?.lifetimeSpent ?? 0) - Math.abs(data.transaction?.amount ?? 0)),
            legacyMigrated: true,
            transactionCount: (wallet?.transactionCount ?? 0) + 1,
            updatedAt: new Date().toISOString(),
          };
          setWallet(updatedSummary);
          void persistWalletToFirestore(uid, updatedSummary, true);
          if (data.transaction) {
            setRecentTransactions((prev) =>
              [data.transaction!, ...prev.filter((t) => t.id !== data.transaction!.id)].slice(0, 40),
            );
          }
          return data.balance;
        }
        return null;
      } catch {
        return null;
      }
    },
    [firebaseUser?.uid, firebaseUser?.email, displayName, wallet, getBearerHeader, persistWalletToFirestore],
  );

  const getClueCost = useCallback(
    (clueKey: string) => resolveEffectiveClueCost(pricing, clueKey),
    [pricing],
  );

  const applyPricingUpdate = useCallback((next: CluePricingConfig) => {
    setPricing(next);
  }, []);

  const applyWalletUpdate = useCallback(
    (next: LearnerStarWalletSummary) => {
      if (firebaseUser?.uid && next.uid === firebaseUser.uid) {
        setWallet(next);
        setWalletLoaded(true);
        void persistWalletToFirestore(firebaseUser.uid, next, true);
      }
    },
    [firebaseUser?.uid, persistWalletToFirestore],
  );

  const value = useMemo<StarEconomyContextValue>(
    () => ({
      pricing,
      wallet,
      recentTransactions,
      walletLoaded,
      cloudWalletAuthoritative,
      isSignedIn: Boolean(firebaseUser?.uid),
      getClueCost,
      refreshPricing,
      refreshWallet,
      syncLegacyStarsOnce,
      recordEarnedStars,
      unlockClue,
      refundClue,
      applyPricingUpdate,
      applyWalletUpdate,
    }),
    [
      pricing,
      wallet,
      recentTransactions,
      walletLoaded,
      cloudWalletAuthoritative,
      firebaseUser?.uid,
      getClueCost,
      refreshPricing,
      refreshWallet,
      syncLegacyStarsOnce,
      recordEarnedStars,
      unlockClue,
      refundClue,
      applyPricingUpdate,
      applyWalletUpdate,
    ],
  );

  return <StarEconomyContext.Provider value={value}>{children}</StarEconomyContext.Provider>;
};

export function useStarEconomy(): StarEconomyContextValue {
  const ctx = useContext(StarEconomyContext);
  if (!ctx) {
    throw new Error('useStarEconomy must be used within StarEconomyProvider');
  }
  return ctx;
}
