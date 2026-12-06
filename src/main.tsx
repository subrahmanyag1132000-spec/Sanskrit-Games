import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initTheme } from './utils/theme';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary';
import { LearnerAuthProvider } from './contexts/LearnerAuthContext';

initTheme();
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <FirebaseErrorBoundary>
    <LearnerAuthProvider>
      <App />
    </LearnerAuthProvider>
  </FirebaseErrorBoundary>,
);

