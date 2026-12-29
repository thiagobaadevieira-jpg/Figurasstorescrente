import type {
  AdminOverviewResponse,
  AppSettings,
  CatalogResponse,
  Category,
  ClientAccess,
  HomeBanner,
  Sticker,
  StoreProduct,
} from './types';

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  let res:Response;
  try {res=await fetch(url,options)} catch(e){
    if(e instanceof Error && e.name==='AbortError')throw e;
    throw new Error('Falha de conexão. Verifique a internet e confira se os dados foram salvos antes de tentar novamente.');
  }
  const data = await res.json().catch(() => {
    if(res.ok&&res.status!==204)throw new Error('Resposta inesperada do servidor. Atualize a página e confira os dados.');
    return {};
  });
  if (!res.ok) {
    if(res.status===401&&url.startsWith('/api/admin/')&&!['/api/admin/login','/api/admin/logout'].includes(url)&&new Headers(options.headers).get('Authorization')==='Bearer session')window.dispatchEvent(new Event('admin-expired'));
    if(res.status===401&&url.startsWith('/api/catalog')&&!new Headers(options.headers).has('Authorization'))window.dispatchEvent(new Event('client-expired'));
    const reasons:Record<number,string>={
      400:'O servidor recusou os dados enviados. Confira os campos e arquivos.',
      401:url.startsWith('/api/admin/')?'Sessão expirada. Entre novamente no painel.':'Acesso não autorizado. Entre novamente.',
      403:'Acesso negado. Confira as permissões da conta.',
      404:'Registro ou endereço não encontrado. Atualize a página.',
      409:'Os dados mudaram. Reabra o cadastro antes de salvar.',
      413:'O envio ultrapassou o limite do servidor. Reduza o arquivo e tente novamente.',
      429:'Muitas tentativas. Aguarde alguns minutos.',
      500:'Erro interno no servidor. A gravação não foi confirmada.',
      502:'Falha na comunicação com o servidor. Tente novamente.',
      503:'Serviço temporariamente indisponível. Aguarde e tente novamente.',
      504:'O servidor demorou para responder. Confira se as alterações foram salvas.'
    };
    if(typeof data?.error==='string'&&data.error.trim())throw new Error(data.error);
    const ref=res.headers.get('x-vercel-id')?.slice(0,80)
    throw new Error((reasons[res.status]||'O servidor recusou a solicitação sem informar o motivo.')+' (HTTP '+res.status+')'+(ref?' Referência '+ref:''));

  }
  return data as T;
}

export interface PublicSettingsResponse {
  accessMode: 'open' | 'restricted';
  welcomeMessage: string;
  categoryCount: number;
  stickerCount: number;
}

export interface ConversionOptions {
  quality: number;
  height: number;
  width?: number;
}

function stickerForm(files: File[], options: ConversionOptions) {
  const form = new FormData();
  form.append('quality', String(options.quality));
  form.append('height', String(options.height));
  if (options.width !== undefined) form.append('width', String(options.width));
  for (const file of files) form.append('files', file);
  return form;
}

function batches(files:File[]){
  const parts:File[][]=[]
  let bytes=0
  for(const file of files){
    if(file.size>4000000) throw Error('O arquivo '+file.name+' ultrapassa o limite de 4 MB.')
    if(!parts.length || bytes+file.size>4000000 || parts[parts.length-1].length>=30){
      parts.push([])
      bytes=0
    }
    parts[parts.length-1].push(file)
    bytes+=file.size
  }
  return parts
}

export const api = {
  async estimateStickers(token: string, files: File[], options: ConversionOptions, signal: AbortSignal) {
    const sizes=[]
    for(const part of batches(files)){
    const result=await requestJson<{sizes: {bytes: number; width: number; height: number}[]}>('/api/admin/stickers/estimate', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: stickerForm(part, options),
      signal,
    });
    sizes.push(...result.sizes)
    }
    return {sizes}
  },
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

  getCatalog(clientEmail?: string, adminToken?: string, homeOnly=false): Promise<CatalogResponse & {lazy?:boolean}> {
    const headers: Record<string, string> = {};
    if (clientEmail) headers['x-client-email'] = clientEmail;
    if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
    return requestJson(homeOnly?'/api/catalog?view=home':'/api/catalog', { headers });
  },

  categoryIndex(samples:boolean,signal:AbortSignal){
    return requestJson<{categories:(Category & {samples?:Sticker[]})[]}>('/api/catalog?view=categories&samples='+(samples?'1':'0'),{signal})
  },

  async stickerSubset(view:string,value:string,signal:AbortSignal):Promise<Sticker[]>{
    const get=async(params:URLSearchParams)=>(await requestJson<{stickers:Sticker[]}>('/api/catalog?'+params,{signal})).stickers
    if(view!=='favorites')return get(new URLSearchParams({view,value}))
    const ids:string[]=JSON.parse(value)
    const rows:Sticker[]=[]
    for(let i=0;i<ids.length;i+=50){
      const params=new URLSearchParams({view})
      ids.slice(i,i+50).forEach(id=>params.append('ids',id))
      rows.push(...await get(params))
    }
    return rows.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))
  },

  recordCopy(stickerId: string): Promise<{ ok: boolean; copyCount: number }> {
    return requestJson(`/api/stickers/${encodeURIComponent(stickerId)}/copy`, {
      method: 'POST',
    });
  },

  adminLogin(email:string,password: string,code:string): Promise<{ mfa?:boolean; ok: boolean; token: string }> {
    return requestJson('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email,password,code }),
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

  updateCategoryCover(token:string,id:string,file?:File,remove=false):Promise<Category>{
    const body=new FormData();
    if(file) body.append('cover',file);
    if(remove) body.append('removeCover','true');
    return requestJson('/api/admin/categories/'+encodeURIComponent(id)+'/cover',{
      method:'PATCH',headers:{Authorization:'Bearer '+token},body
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
    options: ConversionOptions,
  ): Promise<{ created: Sticker[]; rejected: string[] }> {
    const created:Sticker[]=[],rejected:string[]=[]
    let offset=0
    for(const part of batches(files)){
    const form = stickerForm(part, options);
    form.append('categoryId', categoryId);
    form.append('titles', JSON.stringify(titles.slice(offset,offset+part.length)));
    try {
    const result=await requestJson<{created:Sticker[];rejected:string[]}>('/api/admin/stickers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    created.push(...result.created)
    rejected.push(...result.rejected)
    } catch(error){
      if(!created.length) throw error
      rejected.push(...files.slice(offset).map(file=>file.name))
      break
    }
    offset+=part.length
    }
    return {created,rejected}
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
    payload: { guideVideo?: string; gridDarkness?: number; accessMode?: 'open' | 'restricted'; welcomeMessage?: string; newPassword?: string },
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

  updateHomeBanner(
    token: string,
    payload: {
      kiwiId?:string;
      title?: string;
      subtitle?: string;
      ctaLabel?: string;
      image?: File | null;
      removeImage?: boolean;
    },
  ): Promise<{ ok: boolean; homeBanner: HomeBanner }> {
    const form = new FormData();
    if(payload.kiwiId!==undefined)form.append('kiwiId',payload.kiwiId);
    if (payload.title !== undefined) form.append('title', payload.title);
    if (payload.subtitle !== undefined) form.append('subtitle', payload.subtitle);
    if (payload.ctaLabel !== undefined) form.append('ctaLabel', payload.ctaLabel);
    if (payload.removeImage) form.append('removeImage', 'true');
    if (payload.image) form.append('image', payload.image);
    return requestJson('/api/admin/home-banner', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  },

  createProduct(
    token: string,
    payload: {
      kiwiId?:string;
      title: string;
      description: string;
      priceLabel: string;
      salesUrl: string;
      accessType: 'link' | 'category';
      videoFile?: string;
      postCta?: string;
      accessUrl?: string;
      linkedCategoryId?: string | null;
      cover?: File | null;
    },
  ): Promise<StoreProduct> {
    const form = new FormData();
    form.append('title', payload.title);
    form.append('description', payload.description);
    form.append('priceLabel', payload.priceLabel);
    if(payload.kiwiId)form.append('kiwiId',payload.kiwiId);
    form.append('salesUrl', payload.salesUrl);
    form.append('accessType', payload.accessType);
    if(payload.videoFile!==undefined)form.append('videoFile',payload.videoFile);
    if(payload.postCta!==undefined)form.append('postCta',payload.postCta);
    if (payload.accessUrl) form.append('accessUrl', payload.accessUrl);
    if (payload.linkedCategoryId) form.append('linkedCategoryId', payload.linkedCategoryId);
    if (payload.cover) form.append('cover', payload.cover);
    return requestJson('/api/admin/products', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  },

  updateProduct(
    token: string,
    id: string,
    payload: {
      kiwiId?:string;
      title?: string;
      description?: string;
      priceLabel?: string;
      salesUrl?: string;
      accessType?: 'link' | 'category';
      videoFile?: string;
      postCta?: string;
      accessUrl?: string;
      linkedCategoryId?: string | null;
      active?: boolean;
      cover?: File | null;
      removeCover?: boolean;
    },
  ): Promise<StoreProduct> {
    const form = new FormData();
    if(payload.kiwiId!==undefined)form.append('kiwiId',payload.kiwiId);
    if (payload.title !== undefined) form.append('title', payload.title);
    if (payload.description !== undefined) form.append('description', payload.description);
    if (payload.priceLabel !== undefined) form.append('priceLabel', payload.priceLabel);
    if (payload.salesUrl !== undefined) form.append('salesUrl', payload.salesUrl);
    if (payload.accessType !== undefined) form.append('accessType', payload.accessType);
    if(payload.videoFile!==undefined)form.append('videoFile',payload.videoFile);
    if(payload.postCta!==undefined)form.append('postCta',payload.postCta);
    if (payload.accessUrl !== undefined) form.append('accessUrl', payload.accessUrl);
    if (payload.linkedCategoryId !== undefined) {
      form.append('linkedCategoryId', payload.linkedCategoryId || '');
    }
    if (payload.active !== undefined) form.append('active', String(payload.active));
    if (payload.removeCover) form.append('removeCover', 'true');
    if (payload.cover) form.append('cover', payload.cover);
    return requestJson(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, ...(!payload.cover?{'Content-Type':'application/json'}:{}) },
      body: payload.cover?form:JSON.stringify(Object.fromEntries(form.entries())),
    });
  },

  deleteProduct(token: string, id: string): Promise<{ ok: boolean }> {
    return requestJson(`/api/admin/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  regenerateProductWebhookSecret(
    token: string,
    id: string,
  ): Promise<{ ok: boolean; webhookSecret: string }> {
    return requestJson(`/api/admin/products/${encodeURIComponent(id)}/regenerate-secret`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  toggleProductEmailAccess(
    token: string,
    id: string,
    email: string,
    action: 'grant' | 'revoke',
  ): Promise<{ ok: boolean; unlockedEmails: string[] }> {
    return requestJson(`/api/admin/products/${encodeURIComponent(id)}/unlock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ email, action }),
    });
  },

  testProductWebhook(
    token: string,
    id: string,
    email: string,
    action: 'grant' | 'revoke',
  ): Promise<{ ok: boolean; unlockedEmails: string[] }> {
    return requestJson(`/api/admin/products/${encodeURIComponent(id)}/test-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ email, action }),
    });
  },
};
