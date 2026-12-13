import { useEffect, useState } from 'react';
import { api } from './api';
import { AdminPanel } from './components/AdminPanel';
import { ClientCatalog } from './components/ClientCatalog';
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

  // Validate saved admin session on load if present
  useEffect(() => {
    if (!adminToken) return;
    api.verifyAdmin(adminToken).catch(() => {
      setAdminToken(null);
      try {
        sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      } catch {
        // ignore
      }
    });
  }, [adminToken]);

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

  function handleClientLogout() {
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
        <ClientCatalog
          clientEmail={clientEmail || 'Prévia do Administrador'}
          isAdminPreview={isAdminPreview && Boolean(adminToken)}
          adminToken={adminToken}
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
