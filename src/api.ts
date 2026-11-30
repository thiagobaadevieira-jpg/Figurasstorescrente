import type { AdminOverviewResponse, AppSettings, CatalogResponse, Category, ClientAccess, Sticker } from './types';

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Não foi possível completar a operação.');
  }
  return data as T;
}

export interface PublicSettingsResponse {
  accessMode: 'open' | 'restricted';
  welcomeMessage: string;
  categoryCount: number;
  stickerCount: number;
}

export const api = {
  getPublicSettings(): Promise<PublicSettingsResponse> {
    return requestJson('/api/public/settings');
  },

  clientAccess(email: string): Promise<{ ok: boolean; email: string; accessCount: number }> {
    return requestJson('/api/client/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
  },

  getCatalog(clientEmail?: string, adminToken?: string): Promise<CatalogResponse> {
    const headers: Record<string, string> = {};
    if (clientEmail) headers['x-client-email'] = clientEmail;
    if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
    return requestJson('/api/catalog', { headers });
  },

  recordCopy(stickerId: string): Promise<{ ok: boolean; copyCount: number }> {
    return requestJson(`/api/stickers/${encodeURIComponent(stickerId)}/copy`, {
      method: 'POST',
    });
  },

  adminLogin(password: string): Promise<{ ok: boolean; token: string }> {
    return requestJson('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
  },

  adminLogout(token: string): Promise<{ ok: boolean }> {
    return requestJson('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  verifyAdmin(token: string): Promise<{ ok: boolean }> {
    return requestJson('/api/admin/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  getAdminOverview(token: string): Promise<AdminOverviewResponse> {
    return requestJson('/api/admin/overview', {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  createCategory(token: string, payload: { name: string; description: string }): Promise<Category> {
    return requestJson('/api/admin/categories', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  },

  updateCategory(
    token: string,
    id: string,
    payload: { name?: string; description?: string; order?: number },
  ): Promise<Category> {
    return requestJson(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  },

  deleteCategory(token: string, id: string): Promise<{ ok: boolean; removedStickers: number }> {
    return requestJson(`/api/admin/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  async uploadStickers(
    token: string,
    categoryId: string,
    files: File[],
    titles: string[],
    recommendedBackdrop: 'dark' | 'light',
  ): Promise<{ created: Sticker[]; rejected: string[] }> {
    const form = new FormData();
    form.append('categoryId', categoryId);
    form.append('recommendedBackdrop', recommendedBackdrop);
    form.append('titles', JSON.stringify(titles));
    for (const file of files) {
      form.append('files', file);
    }
    return requestJson('/api/admin/stickers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  },

  updateSticker(
    token: string,
    id: string,
    payload: { title?: string; categoryId?: string; recommendedBackdrop?: 'dark' | 'light' },
  ): Promise<Sticker> {
    return requestJson(`/api/admin/stickers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  },

  deleteSticker(token: string, id: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/admin/stickers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  addClients(
    token: string,
    emailInput: string,
  ): Promise<{ added: ClientAccess[]; invalid: string[]; clients: ClientAccess[] }> {
    return requestJson('/api/admin/clients', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ email: emailInput }),
    });
  },

  updateClient(token: string, id: string, authorized: boolean): Promise<ClientAccess> {
    return requestJson(`/api/admin/clients/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ authorized }),
    });
  },

  deleteClient(token: string, id: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/admin/clients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  updateSettings(
    token: string,
    payload: { accessMode?: 'open' | 'restricted'; welcomeMessage?: string; newPassword?: string },
  ): Promise<{ ok: boolean; settings: AppSettings }> {
    return requestJson('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  },
};
