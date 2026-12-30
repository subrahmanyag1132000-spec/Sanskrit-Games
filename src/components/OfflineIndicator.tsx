import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useLearnerAuth } from '../contexts/LearnerAuthContext';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

interface OfflineIndicatorProps {
  onOpenOfflineCenter?: () => void;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ onOpenOfflineCenter }) => {
  const isOnline = useOnlineStatus();
  const { syncStatus, syncError, pendingSyncCount } = useLearnerAuth();

  const [transientBadge, setTransientBadge] = useState<'online' | 'completed' | null>(null);
  const prevOnlineRef = useRef(isOnline);
  const prevSyncRef = useRef(syncStatus);
  const timerRef = useRef<number | null>(null);

  const scheduleHide = (ms: number) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setTransientBadge(null);
      timerRef.current = null;
    }, ms);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!prevOnlineRef.current && isOnline) {
      setTransientBadge('online');
      scheduleHide(3200);
    }
    prevOnlineRef.current = isOnline;
  }, [isOnline]);

  useEffect(() => {
    if (prevSyncRef.current === 'syncing' && syncStatus === 'synced') {
      setTransientBadge('completed');
      scheduleHide(3500);
    }
    prevSyncRef.current = syncStatus;
  }, [syncStatus]);

  // Priority: Offline -> Syncing -> Error -> Sync Completed -> Back Online
  let mode: 'offline' | 'syncing' | 'error' | 'completed' | 'online' | null = null;
  if (!isOnline) {
    mode = 'offline';
  } else if (syncStatus === 'syncing') {
    mode = 'syncing';
  } else if (syncStatus === 'error' && pendingSyncCount > 0) {
    mode = 'error';
  } else if (transientBadge === 'completed') {
    mode = 'completed';
  } else if (transientBadge === 'online') {
    mode = 'online';
  }

  if (!mode) return null;

  const palette =
    mode === 'offline'
      ? 'bg-amber-600 text-white'
      : mode === 'syncing'
        ? 'bg-[#1D4ED8] text-white'
        : mode === 'error'
          ? 'bg-rose-600 text-white'
          : 'bg-[#15803D] text-white';

  const label =
    mode === 'offline'
      ? pendingSyncCount > 0
        ? `Offline · ${pendingSyncCount} saved to sync later`
        : 'Offline — Using saved lessons & audio'
      : mode === 'syncing'
        ? 'Synchronising progress…'
        : mode === 'error'
          ? syncError || `Sync paused · ${pendingSyncCount} pending`
          : mode === 'completed'
            ? 'Synchronisation completed'
            : 'Back online';

  const Icon =
    mode === 'offline'
      ? WifiOff
      : mode === 'syncing'
        ? RefreshCw
        : mode === 'error'
          ? AlertCircle
          : mode === 'completed'
            ? CheckCircle2
            : Wifi;

  return (
    <button
      type="button"
      onClick={onOpenOfflineCenter}
      role="status"
      aria-live="polite"
      className={`fixed bottom-[calc(68px+env(safe-area-inset-bottom,0px))] left-3 right-3 sm:right-auto max-w-[calc(100vw-24px)] z-50 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold shadow-lg cursor-pointer text-left transition-colors ${palette}`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${mode === 'syncing' ? 'animate-spin' : ''}`} />
      <span className="leading-snug truncate">{label}</span>
    </button>
  );
};
