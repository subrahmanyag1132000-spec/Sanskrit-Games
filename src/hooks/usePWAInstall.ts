import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  applyPendingPWAUpdate,
  dismissPWAUpdateBanner,
  getPWASnapshot,
  initPWAManager,
  subscribePWA,
  triggerPWAInstall,
} from '../utils/pwaManager';

export function usePWAInstall() {
  useEffect(() => {
    initPWAManager();
  }, []);

  const state = useSyncExternalStore(subscribePWA, getPWASnapshot, getPWASnapshot);

  const install = useCallback(async () => {
    return triggerPWAInstall();
  }, []);

  const applyUpdate = useCallback(async () => {
    await applyPendingPWAUpdate();
  }, []);

  const dismissUpdate = useCallback(() => {
    dismissPWAUpdateBanner();
  }, []);

  return {
    ...state,
    install,
    applyUpdate,
    dismissUpdate,
  };
}
