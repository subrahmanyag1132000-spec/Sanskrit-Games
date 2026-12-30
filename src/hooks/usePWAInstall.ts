import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  applyPendingPWAUpdate,
  checkForAppUpdate,
  dismissPendingPWAUpdate,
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
    dismissPendingPWAUpdate();
  }, []);

  const checkForUpdate = useCallback(async () => {
    return checkForAppUpdate({ force: true });
  }, []);

  return {
    ...state,
    install,
    applyUpdate,
    dismissUpdate,
    checkForUpdate,
  };
}
