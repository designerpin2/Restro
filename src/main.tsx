import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    if (
      event.filename?.startsWith('chrome-extension://') ||
      String(event.error?.stack ?? '').includes('chrome-extension://')
    ) {
      event.preventDefault();
    }
  });
  window.addEventListener('unhandledrejection', (event) => {
    const stack = String((event.reason as { stack?: string } | null)?.stack ?? '');
    if (stack.includes('chrome-extension://')) {
      event.preventDefault();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
