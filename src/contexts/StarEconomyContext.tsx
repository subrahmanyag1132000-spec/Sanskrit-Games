import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLearnerAuth } from './LearnerAuthContext';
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

const StarEconomyContext = createContext<StarEconomyContextValue | null>(null);

export const StarEconomyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, profile } = useLearnerAuth();

  const [pricing, setPricing] = useState<CluePricingConfig>(DEFAULT_PRICING);
  const [wallet, setWallet] = useState<LearnerStarWalletSummary | null>(null);
  const [recentTransactions, setRecentTransactions] = useState<StarTransactionRecord[]>([]);
  const [walletLoaded, setWalletLoaded] = useState<boolean>(false);

  const activeUidRef = useRef<string | null>(null);
  const legacySyncInFlightRef = useRef<string | null>(null);

  const displayName = useMemo(
    () => (profile?.nickname || firebaseUser?.displayName || '').trim().slice(0, 64),
    [profile?.nickname, firebaseUser?.displayName],
  );

  const refreshPricing = useCallback(async () => {
    try {
      const res = await fetch('/api/stars/config', { cache: 'no-store' });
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

  const refreshWallet = useCallback(async (): Promise<LearnerStarWalletSummary | null> => {
    const uid = firebaseUser?.uid ?? null;
    if (!uid) {
      setWallet(null);
      setRecentTransactions([]);
      setWalletLoaded(false);
      return null;
    }

    const headers = await getBearerHeader();
    if (!headers) return null;

    try {
      const query = displayName ? `?displayName=${encodeURIComponent(displayName)}` : '';
      const res = await fetch(`/api/stars/wallet${query}`, {
        method: 'GET',
        headers,
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as StarWalletResponse;
      if (activeUidRef.current !== uid) return null;
      setWallet(data.wallet);
      setRecentTransactions(data.recentTransactions ?? []);
      if (data.pricing) {
        setPricing(data.pricing);
      }
      setWalletLoaded(true);
      return data.wallet;
    } catch {
      return null;
    }
  }, [firebaseUser?.uid, displayName, getBearerHeader]);

  // Initial public pricing load
  useEffect(() => {
    void refreshPricing();
  }, [refreshPricing]);

  // Sync wallet whenever signed-in UID changes
  useEffect(() => {
    const uid = firebaseUser?.uid ?? null;
    activeUidRef.current = uid;
    legacySyncInFlightRef.current = null;

    if (!uid) {
      setWallet(null);
      setRecentTransactions([]);
      setWalletLoaded(false);
      return;
    }

    setWalletLoaded(false);
    void refreshWallet();
  }, [firebaseUser?.uid, refreshWallet]);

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
      if (wallet?.legacyMigrated) return wallet;
      if (legacySyncInFlightRef.current === uid) return wallet;

      const headers = await getBearerHeader();
      if (!headers) return null;

      legacySyncInFlightRef.current = uid;
      try {
        const res = await fetch('/api/stars/sync-initial', {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            existingStars: cleanStars,
            displayName,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          wallet?: LearnerStarWalletSummary;
          pricing?: CluePricingConfig;
        };
        if (activeUidRef.current !== uid) return null;
        if (data.wallet) {
          setWallet(data.wallet);
          setWalletLoaded(true);
        }
        if (data.pricing) {
          setPricing(data.pricing);
        }
        return data.wallet ?? null;
      } catch {
        return null;
      } finally {
        if (legacySyncInFlightRef.current === uid) {
          legacySyncInFlightRef.current = null;
        }
      }
    },
    [firebaseUser?.uid, wallet, displayName, getBearerHeader],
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
      if (!headers) return null;

      try {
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
        if (!res.ok) return null;
        const data = (await res.json()) as {
          ok?: boolean;
          wallet?: LearnerStarWalletSummary;
          transaction?: StarTransactionRecord;
        };
        if (activeUidRef.current !== uid) return null;
        if (data.wallet) {
          setWallet(data.wallet);
          setWalletLoaded(true);
        }
        if (data.transaction) {
          setRecentTransactions((prev) => [data.transaction!, ...prev.filter((t) => t.id !== data.transaction!.id)].slice(0, 40));
        }
        return data.wallet ?? null;
      } catch {
        return null;
      }
    },
    [firebaseUser?.uid, wallet, displayName, getBearerHeader],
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
          setWallet((prev) => (prev ? { ...prev, balance: insufficient.balance } : prev));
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
          setWallet((prev) =>
            prev
              ? {
                  ...prev,
                  balance: success.balance,
                  lifetimeEarned: success.lifetimeEarned,
                  lifetimeSpent: success.lifetimeSpent,
                  transactionCount: success.transaction ? prev.transactionCount + 1 : prev.transactionCount,
                  updatedAt: new Date().toISOString(),
                }
              : {
                  uid,
                  email: firebaseUser?.email ?? undefined,
                  displayName: displayName || undefined,
                  balance: success.balance,
                  lifetimeEarned: success.lifetimeEarned,
                  lifetimeSpent: success.lifetimeSpent,
                  legacyMigrated: false,
                  transactionCount: success.transaction ? 1 : 0,
                  updatedAt: new Date().toISOString(),
                },
          );
          if (success.transaction) {
            setRecentTransactions((prev) =>
              [success.transaction!, ...prev.filter((t) => t.id !== success.transaction!.id)].slice(0, 40),
            );
          }
          setWalletLoaded(true);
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
    [firebaseUser, displayName, getBearerHeader],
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
          setWallet((prev) => (prev ? { ...prev, balance: data.balance! } : prev));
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
    [firebaseUser?.uid, getBearerHeader],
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
      }
    },
    [firebaseUser?.uid],
  );

  const value = useMemo<StarEconomyContextValue>(
    () => ({
      pricing,
      wallet,
      recentTransactions,
      walletLoaded,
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
