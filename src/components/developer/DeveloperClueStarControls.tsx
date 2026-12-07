import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  History,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Star,
  Users,
} from 'lucide-react';
import type { ContextualEditTarget } from '../../../shared/contextualMediaTypes';
import {
  resolveEffectiveClueCost,
  STAR_ECONOMY_LIMITS,
  type CluePricingConfig,
  type DeveloperLearnerListResponse,
  type DeveloperLearnerTransactionsResponse,
  type LearnerStarWalletSummary,
  type StarTransactionRecord,
} from '../../../shared/starEconomyTypes';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import { useStarEconomy } from '../../contexts/StarEconomyContext';

interface DeveloperClueStarControlsProps {
  editTarget: ContextualEditTarget;
}

function formatTxTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatTxTypeLabel(type: StarTransactionRecord['type']): string {
  switch (type) {
    case 'earn':
      return 'Earned';
    case 'spend_clue':
      return 'Clue Unlock';
    case 'refund_clue':
      return 'Refund';
    case 'dev_adjust':
      return 'Developer';
    case 'legacy_sync':
      return 'Imported';
    default:
      return type;
  }
}

export const DeveloperClueStarControls: React.FC<DeveloperClueStarControlsProps> = ({
  editTarget,
}) => {
  const { isDeveloperAuthenticated, authHeaders, handleUnauthorized } = useDeveloperMode();
  const { pricing, applyPricingUpdate, applyWalletUpdate } = useStarEconomy();

  const effectiveForItem = useMemo(
    () => resolveEffectiveClueCost(pricing, editTarget.itemKey),
    [pricing, editTarget.itemKey],
  );

  const [itemCostInput, setItemCostInput] = useState<string>(String(effectiveForItem.cost));
  const [defaultCostInput, setDefaultCostInput] = useState<string>(String(pricing.defaultCost));
  const [savingPricing, setSavingPricing] = useState<string | null>(null);

  const [learners, setLearners] = useState<LearnerStarWalletSummary[]>([]);
  const [loadingLearners, setLoadingLearners] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const [transactions, setTransactions] = useState<StarTransactionRecord[]>([]);
  const [loadingTx, setLoadingTx] = useState(false);

  const [adjustMode, setAdjustMode] = useState<'add' | 'deduct'>('add');
  const [adjustAmount, setAdjustAmount] = useState<string>('3');
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjusting, setAdjusting] = useState(false);

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setItemCostInput(String(effectiveForItem.cost));
  }, [effectiveForItem.cost, editTarget.itemKey]);

  useEffect(() => {
    setDefaultCostInput(String(pricing.defaultCost));
  }, [pricing.defaultCost]);

  const loadLearners = useCallback(async () => {
    if (!isDeveloperAuthenticated) return;
    setLoadingLearners(true);
    try {
      const res = await fetch('/api/dev/stars/learners', {
        method: 'GET',
        headers: authHeaders(),
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as DeveloperLearnerListResponse;
      setLearners(data.learners ?? []);
      if (data.pricing) {
        applyPricingUpdate(data.pricing);
      }
      setSelectedUid((prev) => {
        if (prev && (data.learners ?? []).some((l) => l.uid === prev)) return prev;
        return data.learners?.[0]?.uid ?? null;
      });
    } finally {
      setLoadingLearners(false);
    }
  }, [isDeveloperAuthenticated, authHeaders, handleUnauthorized, applyPricingUpdate]);

  const loadTransactions = useCallback(
    async (uid: string) => {
      if (!isDeveloperAuthenticated || !uid) {
        setTransactions([]);
        return;
      }
      setLoadingTx(true);
      try {
        const res = await fetch(
          `/api/dev/stars/learners/${encodeURIComponent(uid)}/transactions?limit=50`,
          {
            method: 'GET',
            headers: authHeaders(),
            cache: 'no-store',
          },
        );
        if (res.status === 401 || res.status === 403) {
          handleUnauthorized();
          return;
        }
        if (!res.ok) {
          setTransactions([]);
          return;
        }
        const data = (await res.json()) as DeveloperLearnerTransactionsResponse;
        setTransactions(data.transactions ?? []);
      } finally {
        setLoadingTx(false);
      }
    },
    [isDeveloperAuthenticated, authHeaders, handleUnauthorized],
  );

  useEffect(() => {
    if (isDeveloperAuthenticated) {
      void loadLearners();
    }
  }, [isDeveloperAuthenticated, loadLearners]);

  useEffect(() => {
    if (selectedUid) {
      void loadTransactions(selectedUid);
    } else {
      setTransactions([]);
    }
  }, [selectedUid, loadTransactions]);

  if (!isDeveloperAuthenticated) return null;

  const parseStarInt = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    if (!Number.isInteger(n)) return null;
    if (n < STAR_ECONOMY_LIMITS.MIN_CLUE_COST || n > STAR_ECONOMY_LIMITS.MAX_CLUE_COST) {
      return null;
    }
    return n;
  };

  const savePricingPatch = async (
    actionKey: string,
    payload: {
      defaultCost?: number;
      clueKey?: string;
      clueCost?: number | null;
      clearAllOverrides?: boolean;
    },
    successText: string,
  ) => {
    setSavingPricing(actionKey);
    setNotice(null);
    try {
      const res = await fetch('/api/dev/stars/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        pricing?: CluePricingConfig;
        error?: string;
      };
      if (!res.ok || !data.pricing) {
        setNotice({ type: 'err', text: data.error || 'Could not save clue star pricing.' });
        return;
      }
      applyPricingUpdate(data.pricing);
      setNotice({ type: 'ok', text: successText });
    } catch {
      setNotice({ type: 'err', text: 'Network error while saving clue star pricing.' });
    } finally {
      setSavingPricing(null);
    }
  };

  const handleSaveItemCost = async (overrideValue?: number) => {
    const parsed = overrideValue ?? parseStarInt(itemCostInput);
    if (parsed === null) {
      setNotice({
        type: 'err',
        text: `Enter a whole number between ${STAR_ECONOMY_LIMITS.MIN_CLUE_COST} and ${STAR_ECONOMY_LIMITS.MAX_CLUE_COST}.`,
      });
      return;
    }
    setItemCostInput(String(parsed));
    await savePricingPatch(
      'item-cost',
      { clueKey: editTarget.itemKey, clueCost: parsed },
      parsed === 0
        ? `Set "${editTarget.itemLabel}" clue to Free.`
        : `Set "${editTarget.itemLabel}" clue cost to ${parsed} ⭐.`,
    );
  };

  const handleResetItemCost = async () => {
    await savePricingPatch(
      'item-reset',
      { clueKey: editTarget.itemKey, clueCost: null },
      `Reset "${editTarget.itemLabel}" to use the common default (${pricing.defaultCost} ⭐).`,
    );
  };

  const handleSaveDefaultCost = async (clearAllOverrides = false) => {
    const parsed = parseStarInt(defaultCostInput);
    if (parsed === null) {
      setNotice({
        type: 'err',
        text: `Default cost must be a whole number between ${STAR_ECONOMY_LIMITS.MIN_CLUE_COST} and ${STAR_ECONOMY_LIMITS.MAX_CLUE_COST}.`,
      });
      return;
    }
    await savePricingPatch(
      clearAllOverrides ? 'default-clear' : 'default-cost',
      { defaultCost: parsed, clearAllOverrides },
      clearAllOverrides
        ? `Applied ${parsed === 0 ? 'Free' : `${parsed} ⭐`} to all Sanskrit clues.`
        : `Updated common default clue cost to ${parsed === 0 ? 'Free' : `${parsed} ⭐`}.`,
    );
  };

  const filteredLearners = learners.filter((l) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (l.displayName || '').toLowerCase().includes(q) ||
      (l.email || '').toLowerCase().includes(q) ||
      l.uid.toLowerCase().includes(q)
    );
  });

  const selectedLearner = learners.find((l) => l.uid === selectedUid) ?? null;

  const handleAdjustBalance = async () => {
    if (!selectedLearner) return;
    const rawQty = Number(adjustAmount.trim());
    if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > STAR_ECONOMY_LIMITS.MAX_DEV_ADJUST_DELTA) {
      setNotice({
        type: 'err',
        text: `Enter a whole number between 1 and ${STAR_ECONOMY_LIMITS.MAX_DEV_ADJUST_DELTA}.`,
      });
      return;
    }
    const trimmedReason = adjustReason.trim();
    if (!trimmedReason) {
      setNotice({ type: 'err', text: 'Please enter a short reason for this star adjustment.' });
      return;
    }

    const delta = adjustMode === 'add' ? rawQty : -rawQty;
    setAdjusting(true);
    setNotice(null);

    try {
      const res = await fetch('/api/dev/stars/adjust', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({
          targetUid: selectedLearner.uid,
          delta,
          reason: trimmedReason,
          displayName: selectedLearner.displayName,
          email: selectedLearner.email,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        wallet?: LearnerStarWalletSummary;
        transaction?: StarTransactionRecord;
        error?: string;
      };
      if (!res.ok || !data.wallet) {
        setNotice({ type: 'err', text: data.error || 'Could not update learner star balance.' });
        return;
      }

      setLearners((prev) =>
        prev.map((l) => (l.uid === data.wallet!.uid ? data.wallet! : l)),
      );
      if (data.transaction) {
        setTransactions((prev) => [data.transaction!, ...prev]);
      }
      applyWalletUpdate(data.wallet);
      setAdjustReason('');
      setNotice({
        type: 'ok',
        text: `${delta > 0 ? `Added +${delta}` : `Deducted ${Math.abs(delta)}`} ⭐ for ${selectedLearner.displayName || selectedLearner.email || selectedLearner.uid.slice(0, 8)}. New balance: ${data.wallet.balance} ⭐.`,
      });
    } catch {
      setNotice({ type: 'err', text: 'Network error while updating learner star balance.' });
    } finally {
      setAdjusting(false);
    }
  };

  const customOverrideCount = Object.keys(pricing.perClueCosts).length;

  return (
    <div className="space-y-4">
      {/* 1. THIS CLUE STAR COST */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              <span>This Clue Star Cost</span>
            </div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              {editTarget.itemLabel} ·{' '}
              <span className="font-semibold text-amber-800">
                {effectiveForItem.isCustom ? 'Custom cost' : 'Using default'}
              </span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-lg bg-white border border-amber-200 text-xs font-extrabold text-amber-800 tabular-nums">
            {effectiveForItem.cost === 0 ? 'Free' : `${effectiveForItem.cost} ⭐`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[0, 1, 2, 3, 5].map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={savingPricing !== null}
              onClick={() => void handleSaveItemCost(preset)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                effectiveForItem.cost === preset
                  ? 'bg-amber-600 border-amber-700 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400 hover:bg-amber-50'
              }`}
            >
              {preset === 0 ? 'Free' : `${preset} ⭐`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={STAR_ECONOMY_LIMITS.MIN_CLUE_COST}
            max={STAR_ECONOMY_LIMITS.MAX_CLUE_COST}
            step={1}
            value={itemCostInput}
            onChange={(e) => setItemCostInput(e.target.value)}
            aria-label="Star cost for this clue"
            className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <button
            type="button"
            disabled={savingPricing !== null}
            onClick={() => void handleSaveItemCost()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {savingPricing === 'item-cost' ? 'Saving…' : 'Save Clue Cost'}
          </button>
          {effectiveForItem.isCustom && (
            <button
              type="button"
              disabled={savingPricing !== null}
              onClick={() => void handleResetItemCost()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              title="Use common default star cost"
            >
              <RotateCcw className="w-3 h-3" />
              Default
            </button>
          )}
        </div>
      </div>

      {/* 2. COMMON DEFAULT STAR COST FOR ALL CLUES */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold text-slate-900">
              Common Default Cost (All Clues)
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Applies to every clue without a custom cost
              {customOverrideCount > 0 ? ` · ${customOverrideCount} custom` : ''}
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-xs font-extrabold text-slate-800 tabular-nums">
            {pricing.defaultCost === 0 ? 'Free' : `${pricing.defaultCost} ⭐`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            min={STAR_ECONOMY_LIMITS.MIN_CLUE_COST}
            max={STAR_ECONOMY_LIMITS.MAX_CLUE_COST}
            step={1}
            value={defaultCostInput}
            onChange={(e) => setDefaultCostInput(e.target.value)}
            aria-label="Common default star cost for all clues"
            className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <button
            type="button"
            disabled={savingPricing !== null}
            onClick={() => void handleSaveDefaultCost(false)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {savingPricing === 'default-cost' ? 'Saving…' : 'Save Default'}
          </button>
          {customOverrideCount > 0 && (
            <button
              type="button"
              disabled={savingPricing !== null}
              onClick={() => void handleSaveDefaultCost(true)}
              className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
              title="Replace all custom per-clue costs with this common default"
            >
              Apply to All
            </button>
          )}
        </div>
      </div>

      {/* 3. LEARNER STAR BALANCES & TRANSACTION HISTORY */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-sky-600" />
            <span>Learner Stars &amp; History</span>
          </div>
          <button
            type="button"
            onClick={() => void loadLearners()}
            disabled={loadingLearners}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 transition-colors cursor-pointer"
            title="Refresh learner star wallets"
          >
            <RefreshCw className={`w-3 h-3 ${loadingLearners ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter learners by name, email, or UID…"
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>

        {loadingLearners && learners.length === 0 ? (
          <div className="py-4 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Loading learner wallets…
          </div>
        ) : filteredLearners.length === 0 ? (
          <div className="py-3 text-center text-xs text-slate-500">
            No signed-in learner star wallets found yet.
          </div>
        ) : (
          <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
            {filteredLearners.map((learner) => {
              const isSelected = learner.uid === selectedUid;
              return (
                <button
                  key={learner.uid}
                  type="button"
                  onClick={() => setSelectedUid(learner.uid)}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected ? 'bg-amber-50' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {learner.displayName || learner.email || `Learner ${learner.uid.slice(0, 8)}`}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {learner.email ? `${learner.email} · ` : ''}
                      UID {learner.uid.slice(0, 10)}…
                    </div>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100/80 text-amber-900 text-xs font-extrabold tabular-nums">
                    {learner.balance} ⭐
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {selectedLearner && (
          <div className="space-y-3 pt-1 border-t border-slate-100">
            {/* Adjust Selected Learner Balance */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-700 truncate">
                  Adjust: {selectedLearner.displayName || selectedLearner.email || selectedLearner.uid.slice(0, 10)}
                </span>
                <span className="font-extrabold text-amber-800 tabular-nums shrink-0">
                  Balance: {selectedLearner.balance} ⭐
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAdjustMode('add')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    adjustMode === 'add'
                      ? 'bg-emerald-600 border-emerald-700 text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add ⭐
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustMode('deduct')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    adjustMode === 'deduct'
                      ? 'bg-rose-600 border-rose-700 text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Minus className="w-3.5 h-3.5" />
                  Deduct ⭐
                </button>
                <input
                  type="number"
                  min={1}
                  max={STAR_ECONOMY_LIMITS.MAX_DEV_ADJUST_DELTA}
                  step={1}
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  aria-label="Star adjustment quantity"
                  className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-900 tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Reason (e.g. Class reward / adjustment)…"
                  maxLength={140}
                  className="flex-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button
                  type="button"
                  disabled={adjusting}
                  onClick={() => void handleAdjustBalance()}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {adjusting ? 'Saving…' : 'Apply'}
                </button>
              </div>
            </div>

            {/* Selected Learner Star Transaction History */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-slate-500" />
                <span>Transaction History ({transactions.length})</span>
              </div>

              {loadingTx ? (
                <div className="py-3 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Loading history…
                </div>
              ) : transactions.length === 0 ? (
                <div className="py-2.5 text-center text-[11px] text-slate-500 rounded-xl bg-slate-50 border border-slate-100">
                  No star transactions recorded yet for this learner.
                </div>
              ) : (
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/40">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="px-2.5 py-2 flex items-start justify-between gap-2 text-[11px]">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 break-words">
                          {tx.reason}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {formatTxTypeLabel(tx.type)} · {tx.activity} · {formatTxTime(tx.createdAt)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <div
                          className={`font-extrabold ${
                            tx.amount > 0
                              ? 'text-emerald-700'
                              : tx.amount < 0
                                ? 'text-rose-600'
                                : 'text-slate-600'
                          }`}
                        >
                          {tx.amount > 0 ? `+${tx.amount}` : tx.amount} ⭐
                        </div>
                        <div className="text-[10px] text-slate-500">Bal: {tx.balanceAfter}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Inline Status Notice */}
      {notice && (
        <div
          role="status"
          className={`rounded-xl px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-700'
          }`}
        >
          {notice.type === 'ok' ? <Check className="w-4 h-4 shrink-0" /> : null}
          <span>{notice.text}</span>
        </div>
      )}
    </div>
  );
};
