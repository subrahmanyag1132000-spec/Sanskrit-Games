import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initTheme } from './utils/theme';
import { initPWAManager } from './utils/pwaManager';
import { attemptStaleChunkRecovery } from './utils/lazyWithRetry';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary';
import { LearnerAuthProvider } from './contexts/LearnerAuthContext';
import { DeveloperModeProvider } from './contexts/DeveloperModeContext';
import { StarEconomyProvider } from './contexts/StarEconomyContext';

declare global {
  interface Window {
    __sfAppMounted?: boolean;
    __sfStopBootSplash?: () => void;
  }
}

window.__sfAppMounted = true;
window.__sfStopBootSplash?.();

// Recover cleanly if a mobile browser tries to load a stale JS/CSS chunk after a new deploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  void attemptStaleChunkRecovery();
});

initTheme();
initPWAManager();

createRoot(document.getElementById('root')!).render(
  <FirebaseErrorBoundary>
    <LearnerAuthProvider>
      <DeveloperModeProvider>
        <StarEconomyProvider>
          <App />
        </StarEconomyProvider>
      </DeveloperModeProvider>
    </LearnerAuthProvider>
  </FirebaseErrorBoundary>,
);
