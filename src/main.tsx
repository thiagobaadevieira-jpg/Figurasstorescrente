import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';



createRoot(document.getElementById('root')!).render(<App />);

try {
  if ('caches' in window) void caches.delete('colae-catalog-cache').catch(() => {})
  if ('serviceWorker' in navigator) registerSW({ immediate: true })
} catch {
  // Some embedded browsers restrict offline storage.
}
