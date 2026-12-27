import { lazy, useEffect, useState } from 'react';
import { AdminSession } from './components/AdminSession';
const AdminPanel = lazy(()=>import('./components/AdminPanel').then(m=>({default:m.AdminPanel})));
const ClientCatalog = lazy(()=>import('./components/ClientCatalog').then(m=>({default:m.ClientCatalog})));
import { ClientLogin } from './components/ClientLogin';
import { OfflineIndicator } from './components/OfflineIndicator';

const CLIENT_EMAIL_KEY = 'colae_client_email_v1';
const ADMIN_TOKEN_KEY = 'colae_admin_token_v1';

type AppView = 'client-login' | 'client-catalog' | 'admin';

export default function App() {
  const [clientEmail, setClientEmail] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CLIENT_EMAIL_KEY);
    } catch {
      return null;
    }
  });

  const [adminToken, setAdminToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ADMIN_TOKEN_KEY);
    } catch {
      return null;
    }
  });

  const [view, setView] = useState<AppView>(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
      return 'admin';
    }
    return clientEmail ? 'client-catalog' : 'client-login';
  });

  const [isAdminPreview, setIsAdminPreview] = useState(false);

  function navigateTo(nextView: AppView) {
    setView(nextView);
    if (typeof window !== 'undefined') {
      const targetPath = nextView === 'admin' ? '/admin' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  }

  function handleClientSuccess(email: string) {
    setClientEmail(email);
    setIsAdminPreview(false);
    try {
      localStorage.setItem(CLIENT_EMAIL_KEY, email);
    } catch {
      // ignore
    }
    navigateTo('client-catalog');
  }

  useEffect(()=>{
    const expired=()=>{if(view==='client-catalog'&&!isAdminPreview)clearClient()};
    window.addEventListener('client-expired',expired);
    return ()=>window.removeEventListener('client-expired',expired);
  },[view,isAdminPreview]);
  function handleClientLogout() {
    if(!isAdminPreview)void fetch('/api/client/logout',{method:'POST',keepalive:true}).catch(()=>{});
    clearClient();
  }
  function clearClient() {
    setClientEmail(null);
    setIsAdminPreview(false);
    try {
      localStorage.removeItem(CLIENT_EMAIL_KEY);
    } catch {
      // ignore
    }
    navigateTo('client-login');
  }

  function handleAdminAuthenticated(token: string) {
    setAdminToken(token);
    try {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    } catch {
      // ignore
    }
  }

  function handleAdminLogout() {
    if(typeof BroadcastChannel==='function'){
      const c=new BroadcastChannel('colae-admin-idle');c.postMessage({logout:true});c.close()
    }
    setAdminToken(null);
    setIsAdminPreview(false);
    try {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {
      // ignore
    }
  }

  if (view === 'admin') {
    return (
      <>
        {adminToken==='session'&&<AdminSession exit={handleAdminLogout}/>}
        <AdminPanel
          adminToken={adminToken}
          onAuthenticated={handleAdminAuthenticated}
          onLogout={handleAdminLogout}
          onExitToClient={() => navigateTo(clientEmail ? 'client-catalog' : 'client-login')}
          onPreviewAsClient={() => {
            setIsAdminPreview(true);
            navigateTo('client-catalog');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (view === 'client-catalog' && (clientEmail || (isAdminPreview && adminToken))) {
    return (
      <>
        {isAdminPreview&&adminToken==='session'&&<AdminSession exit={()=>{handleAdminLogout();navigateTo('admin')}}/>}
        <ClientCatalog
          clientEmail={clientEmail || 'Prévia do Administrador'}
          isAdminPreview={isAdminPreview && Boolean(adminToken)}
          adminToken={isAdminPreview?adminToken:null}
          onLogout={handleClientLogout}
          onOpenAdmin={() => {
            setIsAdminPreview(false);
            navigateTo('admin');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      <ClientLogin onSuccess={handleClientSuccess} />
      <OfflineIndicator />
    </>
  );
}
