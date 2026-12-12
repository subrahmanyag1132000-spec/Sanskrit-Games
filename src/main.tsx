import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initTheme } from './utils/theme';
import { initPWAManager } from './utils/pwaManager';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary';
import { LearnerAuthProvider } from './contexts/LearnerAuthContext';
import { DeveloperModeProvider } from './contexts/DeveloperModeContext';
import { StarEconomyProvider } from './contexts/StarEconomyContext';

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
