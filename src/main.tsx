import {Component,Suspense,type ReactNode} from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';



class AppRecovery extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(!this.state.failed)return this.props.children
    return <main className="min-h-screen grid place-items-center p-6 text-center">
      <section className="space-y-4">
        <h1 className="text-xl font-bold">Não foi possível abrir o Colaê</h1>
        <p>Confira sua conexão e tente novamente.</p>
        <button className="rounded-xl bg-[#4A0D2E] text-white px-5 py-3" onClick={()=>window.location.reload()}>Tentar novamente</button>
      </section>
    </main>
  }
}

// A tab left open during a deployment may refer to a retired JS chunk.
// Retry once per minute, even when a reload still serves the old shell.
window.addEventListener('vite:preloadError',()=>{
  try {
    const key='colae_preload_retry'
    const now=Date.now()
    if(navigator.onLine===false||now-Number(sessionStorage.getItem(key))<60000)return
    sessionStorage.setItem(key,String(now))
    window.location.reload()
  } catch { /* Storage may be unavailable. AppRecovery still offers a manual retry. */ }
})

createRoot(document.getElementById('root')!).render(<AppRecovery><Suspense fallback={<p className="p-6">Carregando…</p>}><App /></Suspense></AppRecovery>);

try {
  if ('caches' in window) void Promise.all(['colae-catalog-cache','colae-stickers-png-cache'].map(name=>caches.delete(name))).catch(() => {})
  if ('serviceWorker' in navigator) registerSW({ immediate: true })
} catch {
  // Some embedded browsers restrict offline storage.
}
