import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initTheme } from './utils/theme';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary';
import { LearnerAuthProvider } from './contexts/LearnerAuthContext';
import { DeveloperModeProvider } from './contexts/DeveloperModeContext';
import { StarEconomyProvider } from './contexts/StarEconomyContext';

initTheme();
registerSW({
  immediate: true,
  onNeedReload() {
    // Allow updated service worker caches to activate cleanly in the background
    // without forcing an unexpected mid-session reload that interrupts learner progress.
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    // Proactively check for fresh app shell builds on mobile without triggering reload loops.
    void registration.update().catch(() => {});
    if (typeof document !== 'undefined') {
      let lastCheckAt = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        const now = Date.now();
        if (now - lastCheckAt < 5 * 60 * 1000) return;
        lastCheckAt = now;
        void registration.update().catch(() => {});
      });
    }
  },
});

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

