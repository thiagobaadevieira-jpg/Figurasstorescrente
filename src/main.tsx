import {Suspense} from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';



createRoot(document.getElementById('root')!).render(<Suspense fallback={<p className="p-6">Carregando…</p>}><App /></Suspense>);

try {
  if ('caches' in window) void Promise.all(['colae-catalog-cache','colae-stickers-png-cache'].map(name=>caches.delete(name))).catch(() => {})
  if ('serviceWorker' in navigator) registerSW({ immediate: true })
} catch {
  // Some embedded browsers restrict offline storage.
}
