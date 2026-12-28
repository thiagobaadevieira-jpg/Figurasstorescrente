import {GuideAdmin} from './GuideAdmin';
import {CircleHelp} from 'lucide-react';
import {PhraseGallery} from './PhraseGallery';
import {Quote} from 'lucide-react';
import {GifGallery} from './GifGallery';
import {Film} from 'lucide-react';
import {ClientAccess} from './ClientAccess';
import {CaktoPanel} from './CaktoPanel';
import {AdminMfa} from './AdminMfa';
import {uploadBatches} from '../utils/uploadBatches';
import { defaultGridDarkness, gridTone } from '../utils/gridTone';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  Eye,
  FolderPlus,
  Images,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Store,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { AdminOverviewResponse, Category, Sticker } from '../types';
import { AdminHomeProducts } from './AdminHomeProducts';
import { BrandLogo } from './BrandLogo';
import { StickerPreview } from './StickerPreview';

interface AdminPanelProps {
  adminToken: string | null;
  onAuthenticated: (token: string) => void;
  onLogout: () => void;
  onExitToClient: () => void;
  onPreviewAsClient: () => void;
}

type AdminSection = 'guide' | 'phrases' | 'gifs' | 'products' | 'upload' | 'stickers' | 'categories' | 'clients' | 'settings';

interface QueuedStickerFile {
  id: string;
  file: File;
  previewUrl: string;
  title: string;
}

function formatBytes(bytes?: number): string {
  if (bytes == null) return 'Tamanho indisponível';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function stickerFormat(sticker: Sticker): string {
  const extension = sticker.imageUrl?.match(/\.(png|webp|avif)(?:[?#]|$)/i)?.[1];
  if (extension) return extension.toUpperCase() === 'WEBP' ? 'WebP' : extension.toUpperCase();
  return sticker.kind === 'preset' ? 'PNG' : 'Formato desconhecido';
}

function totalMegabytes(stickers: Sticker[]): string {
  const bytes = stickers.reduce((sum, item) => sum + (item.fileSize ?? 0), 0);
  const mb = bytes / (1024 * 1024);
  const value = mb > 0 && mb < 0.01 ? '< 0,01' : mb.toLocaleString('pt-BR', {maximumFractionDigits: 2});
  return value + ' MB' + (stickers.some(item => item.fileSize == null) ? ' (parcial)' : '');
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Nunca acessou';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminPanel({
  adminToken,
  onAuthenticated,
  onLogout,
  onExitToClient,
  onPreviewAsClient,
}: AdminPanelProps) {
  const [mfa,setMfa]=useState(false);
  const [code,setCode]=useState('');
  const [adminEmail,setAdminEmail]=useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [section, setSection] = useState<AdminSection>('products');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  // Upload state
  const [uploadCategoryId, setUploadCategoryId] = useState('');
  const [queuedFiles, setQueuedFiles] = useState<QueuedStickerFile[]>([]);
  const [quality, setQuality] = useState(80);
  const [height, setHeight] = useState('1080');
  const [width, setWidth] = useState('1080');
  const [locked, setLocked] = useState(true);
  const options = useMemo(() => ({
    quality, height: Number(height), width: locked ? undefined : Number(width),
  }), [quality, height, width, locked]);
  const validSize = [options.height, options.width ?? 1].every(n => Number.isInteger(n) && n > 0 && n <= 8192);
  const [uploading, setUploading] = useState(false);
  const queueRef = useRef(queuedFiles);
  queueRef.current = queuedFiles;
  const dialog = useRef<HTMLDialogElement>(null);
  const [summary,setSummary] = useState({total:0,processed:0,count:0,original:0,webp:0,error:''});
  const progress=summary.processed;
  const percent=summary.total ? Math.floor(100*progress/summary.total) : 0;
  const savings=summary.original-summary.webp;
  const mb=(bytes:number)=> (bytes>0 && bytes<10485.76 ? '< 0,01' : (bytes/1048576).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}))+' MB';

  const [isDragging, setIsDragging] = useState(false);

  const [showInlineCategory, setShowInlineCategory] = useState(false);
  const [inlineCategoryName, setInlineCategoryName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Library state
  const [libraryCategoryFilter, setLibraryCategoryFilter] = useState<string>('all');
  const [librarySearch, setLibrarySearch] = useState('');
  const [editingSticker, setEditingSticker] = useState<Sticker | null>(null);
  const [editStickerTitle, setEditStickerTitle] = useState('');
  const [editStickerCat, setEditStickerCat] = useState('');
  const [confirmDeleteStickerId, setConfirmDeleteStickerId] = useState<string | null>(null);

  // Categories state
  const [coverBusy,setCoverBusy]=useState<string|null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);

  const [accessClient,setAccessClient]=useState<{id:string;email:string}|null>(null)
  // Clients state
  const [newClientEmails, setNewClientEmails] = useState('');
  const [clientSearch, setClientSearch] = useState('');

  // Settings state
  const [gridDarkness, setGridDarkness] = useState(defaultGridDarkness);
  const [welcomeDraft, setWelcomeDraft] = useState('');

  const [savingSettings, setSavingSettings] = useState(false);

  const showNotice = useCallback((type: 'ok' | 'error', text: string) => {
    setNotice({ type, text });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const loadOverview = useCallback(async (token: string) => {
    setLoading(true);
    try {
      const data = await api.getAdminOverview(token);
      setOverview(data);
      setWelcomeDraft(data.settings.welcomeMessage);
      setGridDarkness(data.settings.gridDarkness ?? defaultGridDarkness);
      setUploadCategoryId((prev) =>
        prev && data.categories.some((c) => c.id === prev)
          ? prev
          : data.categories[0]?.id || '',
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sessão expirada.';
      if (message.toLowerCase().includes('sessão') || message.toLowerCase().includes('expirada')) {
        if(token==='session')window.dispatchEvent(new Event('admin-expired'))
        else onLogout();
      } else {
        showNotice('error', message);
      }
    } finally {
      setLoading(false);
    }
  }, [onLogout, showNotice]);

  useEffect(() => {
    if (adminToken) {
      loadOverview(adminToken);
    }
  }, [adminToken, loadOverview]);

  useEffect(()=>{
    const retry=()=>{if(adminToken&&!overview)void loadOverview(adminToken)}
    window.addEventListener('admin-resumed',retry)
    return ()=>window.removeEventListener('admin-resumed',retry)
  },[adminToken,overview,loadOverview])
  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      queueRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  async function handleAdminLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await api.adminLogin(adminEmail,password,code);
      if(res.mfa){setMfa(true);return}
      setMfa(false);setCode('');
      setPassword('');
      onAuthenticated(res.token);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Senha inválida.');
    } finally {
      setLoggingIn(false);
    }
  }

  function addStickerFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    const validFiles: QueuedStickerFile[] = [];
    let skipped = 0;

    for (const file of incoming) {
      const supported = ['image/png', 'image/webp', 'image/avif'].includes(file.type) || /\.(png|webp|avif)$/i.test(file.name);
      if (!supported) {
        skipped += 1;
        continue;
      }
      const cleanTitle = file.name
        .replace(/\.(png|webp|avif)$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      validFiles.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        title: cleanTitle || 'Figurinha',
      });
    }

    if (skipped > 0) {
      showNotice(
        'error',
        `${skipped} ${skipped === 1 ? 'arquivo ignorado' : 'arquivos ignorados'}: envie apenas imagens em PNG, WebP ou AVIF.`,
      );
    }
    if (validFiles.length > 0) {
      setQueuedFiles((prev) => [...prev, ...validFiles]);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addStickerFiles(e.dataTransfer.files);
    }
  }

  function removeQueuedFile(id: string) {
    setQueuedFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  async function handleUploadQueued() {
    if (!adminToken || uploading || !validSize || queuedFiles.length === 0) return;
    if (!uploadCategoryId) {
      showNotice('error', 'Crie ou selecione uma categoria antes de enviar.');
      return;
    }

    const stats={total:queuedFiles.length,processed:0,count:0,original:0,webp:0,error:''};
    const done=new Set<string>();
    setSummary({...stats});
    setUploading(true);
    dialog.current?.showModal();
    try {
      await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      for(const batch of uploadBatches(queuedFiles)){
        const files=batch.map(({file},i)=>new File([file],i+'.'+file.name.split('.').pop(),{type:file.type}));
        const result=await api.uploadStickers(adminToken,uploadCategoryId,files,[],options);
        const failed=new Set(result.rejected);
        batch.forEach((item,i)=>{
          if(failed.has(files[i].name)) return;
          done.add(item.id);
          stats.original+=item.file.size;
        });
        stats.count+=result.created.length;
        stats.processed+=batch.length;
        stats.webp+=result.created.reduce((sum,sticker)=>sum+(sticker.fileSize??0),0);
        setSummary({...stats});
      }
    } catch (err) {
      stats.error=err instanceof Error ? err.message : 'Erro ao enviar figurinhas.';
    } finally {
      for(const item of queuedFiles) if(done.has(item.id)) URL.revokeObjectURL(item.previewUrl);
      setQueuedFiles(prev=>prev.filter(item=>!done.has(item.id)));
      setSummary({...stats});
      setUploading(false);
      if(done.size) await loadOverview(adminToken);
    }
  }

  async function handleInlineCreateCategory(e: FormEvent) {
    e.preventDefault();
    if (!adminToken || !inlineCategoryName.trim()) return;
    try {
      const created = await api.createCategory(adminToken, {
        name: inlineCategoryName.trim(),
        description: 'Figurinhas em PNG prontas para copiar e colar nos Stories.',
      });
      setInlineCategoryName('');
      setShowInlineCategory(false);
      await loadOverview(adminToken);
      setUploadCategoryId(created.id);
      showNotice('ok', `Categoria "${created.name}" criada.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao criar categoria.');
    }
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    if (!adminToken || !newCatName.trim()) return;
    try {
      const created = await api.createCategory(adminToken, {
        name: newCatName.trim(),
        description: newCatDesc.trim(),
      });
      setNewCatName('');
      setNewCatDesc('');
      await loadOverview(adminToken);
      showNotice('ok', `Categoria "${created.name}" adicionada.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao criar categoria.');
    }
  }

  async function handleCategoryCover(id:string,file?:File,remove=false){
    if(!adminToken) return;
    setCoverBusy(id);
    try {const result=await api.updateCategoryCover(adminToken,id,file,remove);await loadOverview(adminToken);showNotice('ok',remove?'Capa removida.':'Capa salva · '+(result.coverInfo||''))}
    catch(err){showNotice('error',err instanceof Error?err.message:'Falha ao salvar capa.')}
    finally{setCoverBusy(null)}
  }

  async function handleSaveCategoryEdit(id: string) {
    if (!adminToken || !editCatName.trim()) return;
    try {
      await api.updateCategory(adminToken, id, {
        name: editCatName.trim(),
        description: editCatDesc.trim(),
      });
      setEditingCategoryId(null);
      await loadOverview(adminToken);
      showNotice('ok', 'Categoria atualizada.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao atualizar categoria.');
    }
  }

  async function handleMoveCategory(cat: Category, direction: -1 | 1) {
    if (!adminToken || !overview) return;
    const list = overview.categories;
    const idx = list.findIndex((c) => c.id === cat.id);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= list.length) return;
    const other = list[swapIdx];
    try {
      await Promise.all([
        api.updateCategory(adminToken, cat.id, { order: other.order }),
        api.updateCategory(adminToken, other.id, { order: cat.order }),
      ]);
      await loadOverview(adminToken);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao reordenar.');
    }
  }

  async function handleDeleteCategory(id: string) {
    if (!adminToken) return;
    try {
      await api.deleteCategory(adminToken, id);
      setConfirmDeleteCatId(null);
      await loadOverview(adminToken);
      showNotice('ok', 'Categoria removida.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao excluir categoria.');
    }
  }

  async function handleSaveStickerEdit(e: FormEvent) {
    e.preventDefault();
    if (!adminToken || !editingSticker) return;
    try {
      await api.updateSticker(adminToken, editingSticker.id, {
        title: editStickerTitle.trim(),
        categoryId: editStickerCat,
      });
      setEditingSticker(null);
      await loadOverview(adminToken);
      showNotice('ok', 'Figurinha atualizada.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao atualizar figurinha.');
    }
  }

  async function handleDeleteSticker(id: string) {
    if (!adminToken) return;
    try {
      await api.deleteSticker(adminToken, id);
      setConfirmDeleteStickerId(null);
      await loadOverview(adminToken);
      showNotice('ok', 'Figurinha excluída.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao excluir figurinha.');
    }
  }

  async function handleAddClients(e: FormEvent) {
    e.preventDefault();
    if (!adminToken || !newClientEmails.trim()) return;
    try {
      const res = await api.addClients(adminToken, newClientEmails);
      setNewClientEmails('');
      await loadOverview(adminToken);
      showNotice(
        'ok',
        res.added.length > 0
          ? `${res.added.length} ${res.added.length === 1 ? 'e-mail autorizado' : 'e-mails autorizados'}.`
          : 'E-mails atualizados na lista.',
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao adicionar e-mails.');
    }
  }

  async function handleToggleClient(id: string, authorized: boolean) {
    if (!adminToken) return;
    try {
      await api.updateClient(adminToken, id, authorized);
      await loadOverview(adminToken);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao alterar permissão.');
    }
  }

  async function handleDeleteClient(id: string) {
    if (!adminToken) return;
    try {
      await api.deleteClient(adminToken, id);
      await loadOverview(adminToken);
      showNotice('ok', 'E-mail removido da lista.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao remover e-mail.');
    }
  }

  async function handleToggleAccessMode(mode: 'open' | 'restricted') {
    if (!adminToken) return;
    try {
      await api.updateSettings(adminToken, { accessMode: mode });
      await loadOverview(adminToken);
      showNotice(
        'ok',
        mode === 'restricted'
          ? 'Acesso restrito ativado: somente e-mails liberados entram.'
          : 'Acesso aberto ativado: qualquer e-mail válido pode entrar.',
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao atualizar modo de acesso.');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!adminToken) return;
    setSavingSettings(true);
    try {
      await api.updateSettings(adminToken, {
        welcomeMessage: welcomeDraft,
        gridDarkness,

      });

      await loadOverview(adminToken);
      showNotice('ok', 'Configurações salvas com sucesso.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSavingSettings(false);
    }
  }

  const filteredStickers = useMemo(() => {
    if (!overview) return [];
    const q = librarySearch.trim().toLowerCase();
    return overview.stickers.filter((s) => {
      if (libraryCategoryFilter !== 'all' && s.categoryId !== libraryCategoryFilter) return false;
      if (q && !s.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [overview, libraryCategoryFilter, librarySearch]);

  const filteredClients = useMemo(() => {
    if (!overview) return [];
    const q = clientSearch.trim().toLowerCase();
    if (!q) return overview.clients;
    return overview.clients.filter((c) => c.email.toLowerCase().includes(q));
  }, [overview, clientSearch]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    overview?.categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [overview]);

  // Admin Login Screen
  if (!adminToken) {
    return (
      <div className="min-h-screen bg-[#FCFBF9] text-[#2C081C] flex flex-col">
        <header className="h-16 border-b border-[#4A0D2E]/8 bg-[#FCFBF9]">
          <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between">
            <BrandLogo size="sm" />
            <button
              type="button"
              onClick={onExitToClient}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#6E5A65] hover:text-[#4A0D2E] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar ao site</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-5 py-12">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#4A0D2E]/12 p-7 sm:p-8">
            <div className="w-11 h-11 rounded-xl bg-[#4A0D2E] text-white flex items-center justify-center mb-5">
              <Lock className="w-5 h-5" />
            </div>

            <h1 className="font-display font-extrabold text-2xl text-[#4A0D2E]">
              Painel Administrativo
            </h1>
            <p className="mt-1.5 text-sm text-[#6E5A65]">
              Gerencie categorias, suba figurinhas em PNG, WebP ou AVIF e controle os e-mails de acesso.
            </p>

            <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold">E-mail do administrador<input type="email" required autoComplete="username" className="block w-full rounded-xl border p-3 mb-4" value={adminEmail} onChange={e=>setAdminEmail(e.target.value)}/></label>
                <label htmlFor="admin-password" className="block text-sm font-semibold text-[#4A0D2E] mb-1.5">
                  Senha de administrador
                </label>
                <input
                  id="admin-password"
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="Digite sua senha"
                  className="w-full h-12 px-4 rounded-xl bg-white border border-[#4A0D2E]/18 text-sm text-[#2C081C] focus:outline-none focus:border-[#F9412E] focus:ring-3 focus:ring-[#F9412E]/15"
                  required
                />
              </div>

              {mfa&&<label>Código do autenticador<input required autoComplete="one-time-code" inputMode="numeric" maxLength={6} className="block border rounded-xl w-full p-3" value={code} onChange={e=>setCode(e.target.value)}/></label>}
              {loginError && (
                <p role="alert" className="text-sm font-medium text-[#C82315]">
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                disabled={loggingIn}
                className="w-full h-12 rounded-xl bg-[#F9412E] hover:bg-[#E13220] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                {loggingIn ? 'Entrando...' : 'Entrar no painel'}
              </button>
            </form>

            <p className="mt-5 pt-4 border-t border-[#4A0D2E]/8 text-xs text-[#7A6671]">
              Use o e-mail e a senha cadastrados no Supabase Auth.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const navItems: { id: AdminSection; label: string; shortLabel: string; icon: typeof Upload }[] = [
    { id: 'products', label: 'Home & Produtos', shortLabel: 'Home', icon: Store },
    { id: 'upload', label: 'Subir figurinhas', shortLabel: 'Subir', icon: Upload },
    { id: 'stickers', label: 'Figurinhas', shortLabel: 'Fig.', icon: Images },
    { id: 'categories', label: 'Categorias', shortLabel: 'Categorias', icon: FolderPlus },
    { id:'phrases', label:'Frases', shortLabel:'Frases', icon:Quote },
    { id: 'gifs', label:'GIFs', shortLabel:'GIFs', icon:Film },
    { id: 'clients', label: 'Clientes (E-mails)', shortLabel: 'Clientes', icon: Users },
    { id:'guide', label:'Como colar', shortLabel:'Como colar', icon:CircleHelp },
    { id: 'settings', label: 'Configurações', shortLabel: 'Ajustes', icon: Settings },
  ];

  const mobileNavItems = navItems.filter((item) => item.id !== 'settings');


  return (
    <div className="min-h-screen bg-[#FCFBF9] text-[#2C081C] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#4A0D2E]/10">
        <div className="h-16 px-6 flex items-center border-b border-[#4A0D2E]/8">
          <BrandLogo size="sm" />
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#4A0D2E] text-white'
                    : 'text-[#5A4651] hover:bg-[#F5F1EC] hover:text-[#2C081C]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#4A0D2E]/8 space-y-2">
          <button
            type="button"
            onClick={onPreviewAsClient}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#4A0D2E]/15 bg-[#FCFBF9] text-sm font-medium text-[#4A0D2E] hover:bg-[#F5F1EC] transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>Ver como cliente</span>
          </button>
          <button
            type="button"
            onClick={() => {
              api.adminLogout(adminToken).catch(() => undefined);
              onLogout();
            }}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-[#7A6671] hover:text-[#C82315] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair do Admin</span>
          </button>
        </div>
      </aside>

      {/* Compact Mobile Header (navigation moved to bottom tab bar) */}
      <div className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#4A0D2E]/10">
        <div className="h-[52px] px-4 flex items-center justify-between gap-3">
          <BrandLogo size="sm" />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPreviewAsClient}
              className="px-3 py-1.5 min-h-[36px] rounded-lg bg-[#4A0D2E] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Ver app
            </button>
            <button
              type="button"
              onClick={() => setSection('settings')}
              aria-label="Configurações"
              className={`w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer ${
                section === 'settings'
                  ? 'bg-[#F9412E]/12 text-[#F9412E]'
                  : 'text-[#6E5A65] hover:text-[#4A0D2E]'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                api.adminLogout(adminToken).catch(() => undefined);
                onLogout();
              }}
              aria-label="Sair"
              className="w-9 h-9 flex items-center justify-center rounded-lg text-[#6E5A65] hover:text-[#C82315] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top bar with stats summary */}
        <header className="bg-white border-b border-[#4A0D2E]/8 px-5 sm:px-8 py-5">
          <div className="max-w-6xl mx-auto flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#7A6671]">Painel Colaê</p>
                <h1 className="font-display font-extrabold text-2xl text-[#4A0D2E]">
                  {navItems.find((n) => n.id === section)?.label}
                </h1>
              </div>

              {section !== 'upload' && (
                <button
                  type="button"
                  onClick={() => setSection('upload')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F9412E] hover:bg-[#E13220] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Subir figurinhas</span>
                </button>
              )}
            </div>

            {/* Clean flat 4-column metric strip */}
            {overview && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <div className="rounded-xl bg-[#FCFBF9] border border-[#4A0D2E]/10 px-4 py-3">
                  <p className="text-xs text-[#7A6671]">Figurinhas</p>
                  <p className="mt-1 font-display font-extrabold text-2xl text-[#4A0D2E] tabular-nums">
                    {overview.stats.totalStickers}
                    <span className="ml-2 inline-block text-sm font-medium text-[#7A6671]">
                      {totalMegabytes(overview.stickers)}
                    </span>
                  </p>
                </div>
                <div className="rounded-xl bg-[#FCFBF9] border border-[#4A0D2E]/10 px-4 py-3">
                  <p className="text-xs text-[#7A6671]">Categorias</p>
                  <p className="mt-1 font-display font-extrabold text-2xl text-[#4A0D2E] tabular-nums">
                    {overview.stats.totalCategories}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FCFBF9] border border-[#4A0D2E]/10 px-4 py-3">
                  <p className="text-xs text-[#7A6671]">Cópias nos Stories</p>
                  <p className="mt-1 font-display font-extrabold text-2xl text-[#4A0D2E] tabular-nums">
                    {overview.stats.totalCopies}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FCFBF9] border border-[#4A0D2E]/10 px-4 py-3">
                  <p className="text-xs text-[#7A6671]">E-mails registrados</p>
                  <p className="mt-1 font-display font-extrabold text-2xl text-[#4A0D2E] tabular-nums">
                    {overview.stats.totalClients}
                  </p>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 px-5 sm:px-8 py-7 pb-24 lg:pb-10 max-w-6xl w-full mx-auto">
          {notice && (
            <div
              role="status"
              className={`mb-6 px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between gap-3 ${
                notice.type === 'ok'
                  ? 'bg-[#F1FAF4] border-[#16A34A]/25 text-[#14532D]'
                  : 'bg-[#FEF2F2] border-[#DC2626]/25 text-[#991B1B]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {notice.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                )}
                <span>{notice.text}</span>
              </span>
              <button type="button" onClick={() => setNotice(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loading && !overview ? (
            <div className="h-64 rounded-2xl bg-[#F2EDE7] animate-pulse" />
          ) : !overview ? null : section === 'products' ? (
            <AdminHomeProducts
              adminToken={adminToken}
              homeBanner={overview.homeBanner}
              products={overview.products}
              categories={overview.categories}
              webhookLogs={overview.webhookLogs}
              onRefresh={() => loadOverview(adminToken)}
              onNotice={showNotice}
            />
          ) : section === 'upload' ? (
            /* SECTION 1: UPLOAD PNG STICKERS */
            <div className="space-y-6">
              <div className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="upload-category" className="text-sm font-semibold text-[#4A0D2E]">
                        Categoria de destino
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowInlineCategory((v) => !v)}
                        className="text-xs font-semibold text-[#F9412E] hover:underline cursor-pointer"
                      >
                        {showInlineCategory ? 'Cancelar' : '+ Nova categoria'}
                      </button>
                    </div>

                    {showInlineCategory ? (
                      <form onSubmit={handleInlineCreateCategory} className="flex gap-2">
                        <input
                          type="text"
                          value={inlineCategoryName}
                          onChange={(e) => setInlineCategoryName(e.target.value)}
                          placeholder="Ex: Dias da Semana"
                          className="flex-1 h-11 px-3.5 rounded-xl border border-[#4A0D2E]/20 text-sm focus:outline-none focus:border-[#F9412E]"
                          required
                        />
                        <button
                          type="submit"
                          className="px-4 h-11 rounded-xl bg-[#4A0D2E] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Criar
                        </button>
                      </form>
                    ) : (
                      <select
                        id="upload-category"
                        value={uploadCategoryId}
                        onChange={(e) => setUploadCategoryId(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#4A0D2E]/18 text-sm text-[#2C081C] focus:outline-none focus:border-[#F9412E]"
                      >
                        {overview.categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <fieldset disabled={uploading} className="min-w-0">
                    <label htmlFor="quality" className="flex justify-between text-sm font-semibold">
                      Qualidade WebP <output className="text-[#F9412E]">{quality}%</output>
                    </label>
                    <input id="quality" type="range" min="1" max="100" value={quality}
                      onChange={e => setQuality(e.target.valueAsNumber)}
                      className="w-full mt-3 accent-[#F9412E] cursor-pointer" />
                    <div className="flex justify-between text-xs text-[#7A6671]"><span>Menor arquivo</span><span>Mais detalhes</span></div>
                  </fieldset>
                  <fieldset disabled={uploading} className="min-w-0 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="text-sm font-semibold">Largura (px)
                        <input type="number" min="1" max="8192" disabled={locked} placeholder="Auto"
                          value={locked ? '' : width} onChange={e => setWidth(e.target.value)}
                          className="block w-full mt-1.5 h-11 px-3 border border-[#4A0D2E]/20 rounded-xl disabled:bg-stone-100 font-normal" />
                      </label>
                      <label className="text-sm font-semibold">Altura (px)
                        <input type="number" min="1" max="8192" value={height} onChange={e => setHeight(e.target.value)}
                          className="block w-full mt-1.5 h-11 px-3 border border-[#4A0D2E]/20 rounded-xl font-normal" />
                      </label>
                    </div>
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input type="checkbox" role="switch" checked={locked} onChange={e => setLocked(e.target.checked)}
                        className="appearance-none w-9 h-5 rounded-full bg-stone-300 checked:bg-[#F9412E] p-0.5 before:block before:rounded-full before:size-4 before:bg-white checked:before:translate-x-4 cursor-pointer" />
                      Manter proporção original
                    </label>
                    {!validSize && <p role="alert">Use dimensões inteiras entre 1 e 8192 px.</p>}
                  </fieldset>
                </div>

                {/* Drag & Drop PNG Zone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`rounded-2xl border-2 border-dashed p-10 text-center transition-colors cursor-pointer ${
                    isDragging
                      ? 'border-[#F9412E] bg-[#FFF5F3]'
                      : 'border-[#4A0D2E]/20 bg-[#FCFBF9] hover:border-[#F9412E]/60'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,.png,image/webp,.webp,image/avif,.avif"
                    multiple
                    onChange={(e) => {
                      if (e.target.files?.length) addStickerFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F9412E]/10 text-[#F9412E] flex items-center justify-center mb-3">
                    <Upload className="w-6 h-6" />
                  </div>
                  <p className="font-display font-bold text-lg text-[#4A0D2E]">
                    Arraste ou selecione arquivos PNG, WebP ou AVIF
                  </p>
                  <p className="mt-1 text-sm text-[#6E5A65]">
                    Sem limite de quantidade. Envio em lotes automáticos, até 8 MB por arquivo. A conversão mantém a transparência.
                  </p>
                </div>

                {/* Queued PNG Preview List */}
                {queuedFiles.length > 0 && (
                  <div className="space-y-4 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-[#4A0D2E] tabular-nums">
                        Fila de publicação ({queuedFiles.length})
                        <span className="block text-xs font-normal mt-1" aria-live="polite">
                          {validSize ? mb(queuedFiles.reduce((sum,item)=>sum+item.file.size,0))+' em arquivos originais' : 'Confira as dimensões'}
                        </span>
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            queuedFiles.forEach((q) => URL.revokeObjectURL(q.previewUrl));
                            setQueuedFiles([]);
                          }}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium text-[#6E5A65] hover:text-[#2C081C] cursor-pointer"
                        >
                          Limpar fila
                        </button>
                        <button
                          type="button"
                          disabled={uploading || !validSize || !queuedFiles.length}
                          onClick={handleUploadQueued}
                          className="px-5 py-2.5 rounded-xl bg-[#F9412E] hover:bg-[#E13220] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>
                            {uploading
                              ? 'Publicando '+progress+' de '+queuedFiles.length
                              : `Publicar ${queuedFiles.length} ${queuedFiles.length === 1 ? 'figurinha' : 'figurinhas'}`}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                      {queuedFiles.map((item, index) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[#4A0D2E]/12 bg-white overflow-hidden flex flex-col"
                        >
                          <div
                            style={gridTone(overview.settings.gridDarkness)}
                            className="relative aspect-square p-3 flex items-center justify-center bg-checker-light"
                          >
                            <img
                              src={item.previewUrl}
                              alt={item.title}
                              className="w-full h-full object-contain"
                            />
                            <button
                              type="button"
                              onClick={() => removeQueuedFile(item.id)}
                              aria-label="Remover da fila"
                              className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/55 text-white hover:bg-[#C82315] flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="p-2.5 space-y-1">
                            <p title={item.file.name} className="text-xs font-medium px-1">ID ao publicar</p>
                            <p className="text-[11px] text-[#8A7580] px-1 tabular-nums">
                              {formatBytes(item.file.size)} · {item.file.name.split('.').pop()?.toUpperCase()}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : section === 'stickers' ? (
            /* SECTION 2: STICKER LIBRARY MANAGEMENT */
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <select
                    value={libraryCategoryFilter}
                    onChange={(e) => setLibraryCategoryFilter(e.target.value)}
                    aria-label="Filtrar por categoria"
                    className="h-10 px-3.5 rounded-xl bg-white border border-[#4A0D2E]/15 text-sm text-[#2C081C] focus:outline-none focus:border-[#F9412E]"
                  >
                    <option value="all">Todas as categorias ({overview.stickers.length})</option>
                    {overview.categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>

                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-4 h-4 text-[#8E7784] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="Buscar figurinha..."
                      className="w-full h-10 pl-10 pr-3 rounded-xl bg-white border border-[#4A0D2E]/15 text-sm focus:outline-none focus:border-[#F9412E]"
                    />
                  </div>
                </div>

              </div>

              {filteredStickers.length === 0 ? (
                <div className="py-16 text-center rounded-2xl bg-white border border-[#4A0D2E]/10 px-6">
                  <p className="font-display font-bold text-lg text-[#4A0D2E]">
                    Nenhuma figurinha nesta seleção
                  </p>
                  <button
                    type="button"
                    onClick={() => setSection('upload')}
                    className="mt-4 px-5 py-2.5 rounded-xl bg-[#F9412E] text-white text-sm font-semibold cursor-pointer"
                  >
                    Subir figurinhas
                  </button>
                </div>
              ) : (
                <div style={gridTone(overview.settings.gridDarkness)} className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {filteredStickers.map((sticker) => (
                    <div
                      key={sticker.id}
                      className="rounded-2xl bg-white border border-[#4A0D2E]/10 overflow-hidden flex flex-col"
                    >
                      <div className="aspect-square p-4 flex items-center justify-center bg-checker-light">
                        <StickerPreview sticker={sticker} />
                      </div>
                      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                        <div>
                          <p className="text-sm font-semibold text-[#2C081C] truncate">{sticker.title}</p>
                          <p className="text-xs text-[#7A6671] truncate mt-0.5 tabular-nums">
                            {categoryNameMap.get(sticker.categoryId) || 'Sem categoria'} · {sticker.copyCount} cópias
                          </p>
                          <p className="mt-1 text-xs font-medium text-[#4A0D2E] tabular-nums">
                            {stickerFormat(sticker)} · {formatBytes(sticker.fileSize)}
                          </p>
                        </div>

                        {confirmDeleteStickerId === sticker.id ? (
                          <div className="flex items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteSticker(sticker.id)}
                              className="flex-1 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStickerId(null)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#F4EFEA] text-xs font-medium text-[#4A0D2E] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between pt-1 border-t border-[#4A0D2E]/8">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSticker(sticker);
                                setEditStickerTitle(sticker.title);
                                setEditStickerCat(sticker.categoryId);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#4A0D2E] hover:text-[#F9412E] py-1 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStickerId(sticker.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#7A6671] hover:text-[#DC2626] py-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Excluir</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Edit Sticker Modal */}
              {editingSticker && (
                <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
                  <form
                    onSubmit={handleSaveStickerEdit}
                    className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-display font-bold text-lg text-[#4A0D2E]">
                        Editar figurinha
                      </h2>
                      <button
                        type="button"
                        onClick={() => setEditingSticker(null)}
                        className="p-1 text-[#6E5A65] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                        Nome da figurinha
                      </label>
                      <input
                        type="text"
                        value={editStickerTitle}
                        readOnly={/^[0-9]+$/.test(editingSticker.id)}
                        onChange={(e) => setEditStickerTitle(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                        Categoria
                      </label>
                      <select
                        value={editStickerCat}
                        onChange={(e) => setEditStickerCat(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-[#4A0D2E]/18 text-sm bg-white focus:outline-none focus:border-[#F9412E]"
                      >
                        {overview.categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingSticker(null)}
                        className="px-4 py-2 rounded-xl text-sm font-medium text-[#6E5A65] hover:bg-[#F5F1EC] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 rounded-xl bg-[#F9412E] text-white text-sm font-semibold hover:bg-[#E13220] cursor-pointer"
                      >
                        Salvar
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          ) : section === 'categories' ? (
            /* SECTION 3: CATEGORIES MANAGEMENT */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreateCategory}
                className="lg:col-span-4 rounded-2xl bg-white border border-[#4A0D2E]/10 p-5 space-y-4"
              >
                <h2 className="font-display font-bold text-lg text-[#4A0D2E]">Nova categoria</h2>
                <div>
                  <label htmlFor="cat-name" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                    Nome
                  </label>
                  <input
                    id="cat-name"
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Ex: Dias da Semana"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="cat-desc" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                    Descrição breve
                  </label>
                  <textarea
                    id="cat-desc"
                    rows={3}
                    value={newCatDesc}
                    onChange={(e) => setNewCatDesc(e.target.value)}
                    placeholder="O que o cliente encontra nesta categoria..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E] resize-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-[#F9412E] hover:bg-[#E13220] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Criar categoria</span>
                </button>
              </form>

              <div className="lg:col-span-8 rounded-2xl bg-white border border-[#4A0D2E]/10 divide-y divide-[#4A0D2E]/8">
                {overview.categories.map((cat, idx) => {
                  const count = overview.stickers.filter((s) => s.categoryId === cat.id).length;
                  const isEditing = editingCategoryId === cat.id;

                  return (
                    <div key={cat.id} className="p-4 sm:p-5 flex flex-col gap-3">
                      <div className="flex flex-wrap items-center gap-3">
                        {cat.coverUrl && <img src={cat.coverUrl} alt="" className="w-24 h-auto object-contain rounded bg-[#1E121A]" />}
                        <label className="inline-flex items-center rounded-xl border border-[#4A0D2E]/20 bg-[#FFF4EF] px-4 py-2.5 text-sm font-semibold text-[#4A0D2E] cursor-pointer hover:bg-[#FFE9DF] focus-within:ring-2 focus-within:ring-[#F9412E]">
                          {coverBusy===cat.id?'Salvando...':cat.coverUrl?'Trocar capa':'Adicionar capa'}
                          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!!coverBusy} onChange={e=>{const file=e.target.files?.[0];if(file) void handleCategoryCover(cat.id,file);e.currentTarget.value=''}} />
                        </label>
                        {cat.coverUrl && <button type="button" className="text-xs text-red-600" disabled={!!coverBusy} onClick={()=>void handleCategoryCover(cat.id,undefined,true)}>Remover capa</button>}
                        <p className="w-full text-xs leading-5 text-[#6E5A65]">
                          {cat.coverUrl && cat.coverInfo ? 'Capa salva · '+cat.coverInfo : 'Novas capas · Até 1000 px de largura, altura proporcional · WebP a 80% · Envie até 6 MB'}
                        </p>
                      </div>
                      {isEditing ? (
                        <div className="space-y-3">
                          <input
                            type="text"
                            value={editCatName}
                            onChange={(e) => setEditCatName(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/20 text-sm font-semibold"
                          />
                          <input
                            type="text"
                            value={editCatDesc}
                            onChange={(e) => setEditCatDesc(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/20 text-sm"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveCategoryEdit(cat.id)}
                              className="px-4 py-1.5 rounded-lg bg-[#4A0D2E] text-white text-xs font-semibold cursor-pointer"
                            >
                              Salvar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCategoryId(null)}
                              className="px-3 py-1.5 rounded-lg text-xs text-[#6E5A65] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <p className="font-display font-bold text-base text-[#4A0D2E] truncate">
                              {cat.name}
                            </p>
                            <p className="text-xs text-[#6E5A65] mt-0.5">{cat.description}</p>
                            <p className="text-xs text-[#8A7580] mt-1 tabular-nums">
                              {count} {count === 1 ? 'figurinha' : 'figurinhas'}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveCategory(cat, -1)}
                              aria-label="Mover para cima"
                              className="p-2 rounded-lg text-[#6E5A65] hover:bg-[#F4EFEA] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === overview.categories.length - 1}
                              onClick={() => handleMoveCategory(cat, 1)}
                              aria-label="Mover para baixo"
                              className="p-2 rounded-lg text-[#6E5A65] hover:bg-[#F4EFEA] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCategoryId(cat.id);
                                setEditCatName(cat.name);
                                setEditCatDesc(cat.description);
                              }}
                              aria-label="Editar categoria"
                              className="p-2 rounded-lg text-[#4A0D2E] hover:bg-[#F4EFEA] cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>

                            {confirmDeleteCatId === cat.id ? (
                              <div className="flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCategory(cat.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Excluir ({count})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCatId(null)}
                                  className="px-2 py-1.5 rounded-lg text-xs text-[#6E5A65] cursor-pointer"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCatId(cat.id)}
                                aria-label="Excluir categoria"
                                className="p-2 rounded-lg text-[#7A6671] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : section === 'guide' ? (
            <GuideAdmin token={adminToken!} file={overview.settings.guideVideo||''}
              saved={file=>setOverview(old=>old?{...old,settings:{...old.settings,guideVideo:file}}:old)}/>
          ) : section === 'phrases' ? (
            <PhraseGallery token={adminToken!} admin/>
          ) : section === 'gifs' ? (
            <GifGallery token={adminToken!} admin/>
          ) : section === 'clients' ? (
            /* SECTION 4: CLIENT EMAIL ACCESS MANAGEMENT */
            <div className="space-y-6">
              {accessClient && adminToken && <ClientAccess client={accessClient} token={adminToken}
                close={()=>setAccessClient(null)} saved={()=>{
                  setAccessClient(null)
                  showNotice('ok','Acessos atualizados.')
                  void loadOverview(adminToken)
                }}/>}
              {/* Access Mode Toggle */}
              <div className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-base text-[#4A0D2E]">
                    Regra de entrada por e-mail
                  </h2>
                  <p className="text-xs text-[#6E5A65] mt-0.5">
                    {overview.settings.accessMode === 'open'
                      ? 'Qualquer cliente que digitar um e-mail válido entra e fica salvo na lista abaixo.'
                      : 'Somente os e-mails cadastrados e ativos abaixo podem acessar a biblioteca.'}
                  </p>
                </div>

                <div className="inline-flex items-center p-1 rounded-xl bg-[#EFEAE4] self-start shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleAccessMode('open')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      overview.settings.accessMode === 'open'
                        ? 'bg-white text-[#4A0D2E] shadow-xs'
                        : 'text-[#6E5A65]'
                    }`}
                  >
                    Acesso aberto
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleAccessMode('restricted')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      overview.settings.accessMode === 'restricted'
                        ? 'bg-white text-[#4A0D2E] shadow-xs'
                        : 'text-[#6E5A65]'
                    }`}
                  >
                    Somente autorizados
                  </button>
                </div>
              </div>

              {/* Add authorized emails form */}
              <form
                onSubmit={handleAddClients}
                className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-5 space-y-3"
              >
                <label htmlFor="add-emails" className="block text-sm font-semibold text-[#4A0D2E]">
                  Liberar novos e-mails de clientes
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="add-emails"
                    type="text"
                    value={newClientEmails}
                    onChange={(e) => setNewClientEmails(e.target.value)}
                    placeholder="cliente1@email.com, cliente2@email.com"
                    className="flex-1 h-11 px-4 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
                  />
                  <button
                    type="submit"
                    className="h-11 px-5 rounded-xl bg-[#F9412E] hover:bg-[#E13220] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Autorizar e-mail
                  </button>
                </div>
              </form>

              {/* Clients Table */}
              <div className="rounded-2xl bg-white border border-[#4A0D2E]/10 overflow-hidden">
                <div className="p-4 border-b border-[#4A0D2E]/8 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-[#4A0D2E] tabular-nums">
                    Clientes ({filteredClients.length})
                  </p>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-[#8E7784] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Filtrar e-mail..."
                      className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#4A0D2E]/15 text-xs focus:outline-none focus:border-[#F9412E]"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#4A0D2E]/8 text-xs font-semibold text-[#7A6671] bg-[#FCFBF9]">
                        <th className="py-3 px-4">E-mail</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Acessos</th>
                        <th className="py-3 px-4">Último acesso</th>
                        <th className="py-3 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#4A0D2E]/8">
                      {filteredClients.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-sm text-[#7A6671]">
                            Nenhum e-mail registrado ainda.
                          </td>
                        </tr>
                      ) : (
                        filteredClients.map((client) => (
                          <tr key={client.id} className="hover:bg-[#FCFBF9]">
                            <td className="py-3 px-4 font-medium text-[#2C081C]">
                              <div className="max-w-[55vw] break-all">{client.email}</div>
                              <button type="button" aria-haspopup="dialog" onClick={()=>setAccessClient(client)}
                                className="mt-2 rounded-lg border border-[#4A0D2E]/20 px-3 py-2 text-xs font-semibold text-[#4A0D2E] hover:bg-[#FFF4EF]">Gerenciar acessos</button>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                  client.authorized ? 'text-[#15803D]' : 'text-[#B91C1C]'
                                }`}
                              >
                                {client.authorized ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Liberado</span>
                                  </>
                                ) : (
                                  <>
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                    <span>Bloqueado</span>
                                  </>
                                )}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-[#4A0D2E]">
                              {client.accessCount}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#6E5A65] tabular-nums whitespace-nowrap">
                              {formatDate(client.lastAccessAt)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleToggleClient(client.id, !client.authorized)}
                                className="text-xs font-semibold text-[#4A0D2E] hover:text-[#F9412E] mr-3 cursor-pointer"
                              >
                                {client.authorized ? 'Pausar' : 'Liberar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteClient(client.id)}
                                className="text-xs font-medium text-[#7A6671] hover:text-[#DC2626] cursor-pointer"
                              >
                                Remover
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
            <CaktoPanel kiwi token={adminToken} logs={overview.webhookLogs}/>
            <form
              onSubmit={handleSaveSettings}
              className="max-w-xl rounded-2xl bg-white border border-[#4A0D2E]/10 p-6 space-y-5"
            >
              <AdminMfa token={adminToken!}/>
              <div>
                <label htmlFor="welcome-msg" className="block text-sm font-semibold text-[#4A0D2E] mb-1.5">
                  Mensagem da tela de acesso do cliente
                </label>
                <textarea
                  id="welcome-msg"
                  rows={3}
                  value={welcomeDraft}
                  onChange={(e) => setWelcomeDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E] resize-none"
                />
              </div>



              <div className="space-y-3">
                <label htmlFor="grid-tone" className="flex justify-between text-sm font-semibold">
                  Tom da grade <output>{gridDarkness}%</output>
                </label>
                <div style={gridTone(gridDarkness)} className="bg-checker-light rounded-xl h-24 flex items-center justify-evenly text-2xl font-bold">
                  <span className="text-white">Colaê</span><span className="text-black">Colaê</span>
                </div>
                <input id="grid-tone" className="w-full accent-[#F9412E]" type="range" min="0" max="100"
                  value={gridDarkness} onChange={event => setGridDarkness(event.target.valueAsNumber)} />
                <div className="flex justify-between text-xs"><span>Mais claro</span><span>Mais escuro</span></div>
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="px-6 py-2.5 rounded-xl bg-[#F9412E] hover:bg-[#E13220] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {savingSettings ? 'Salvando...' : 'Salvar configurações'}
              </button>
            </form>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar for Admin (5 primary tabs; Settings in header) */}
      <nav
        aria-label="Navegação administrativa"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#4A0D2E]/10 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-8 h-[60px] items-center">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#F9412E]' : 'text-[#7A6671] active:text-[#4A0D2E]'
                }`}
              >
                <Icon className="w-[20px] h-[20px]" strokeWidth={active ? 2.3 : 1.8} />
                <span className={`text-[9px] min-[390px]:text-[10px] leading-none whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.id==='categories'?'Categ.':item.id==='guide'?<>Como<br/>colar</>:item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      <dialog ref={dialog} aria-labelledby="publish-title" onCancel={e=>{if(uploading)e.preventDefault()}}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl p-6 shadow-xl text-[#4A0D2E] bg-white backdrop:bg-black/50">
        <h2 id="publish-title" className="font-display font-bold text-xl">
          {uploading?'Convertendo e publicando':summary.count===summary.total?'Publicação concluída':'Publicação parcial'}
        </h2>
        <div aria-live="polite" className="flex justify-between mt-5 text-sm tabular-nums">
          <span>{summary.count} de {summary.total} publicadas</span><strong>{percent}%</strong>
        </div>
        <div role="progressbar" aria-label="Progresso do lote" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
          className="mt-2 h-3 rounded-full overflow-hidden bg-[#F2EBE9]">
          <div style={{width:percent+'%'}} className="h-full rounded-full bg-[#F9412E] transition-all duration-300" />
        </div>
        <div className="bg-[#FAF6F4] p-4 rounded-2xl space-y-2 text-sm mt-5 tabular-nums">
          <p className="flex justify-between">Originais publicados <span>{mb(summary.original)}</span></p>
          <p className="flex justify-between">WebP <span>{mb(summary.webp)}</span></p>
          <p className="flex justify-between border-t border-black/10 pt-2 font-bold">
            {savings<0?'Aumento':'Economia'} <span>{mb(Math.abs(savings))}</span>
          </p>
        </div>
        {uploading ? <p className="mt-4 text-sm">Mantenha esta janela aberta.</p> : <>
          {summary.error && <p role="alert" className="mt-4 text-sm text-red-700">{summary.error}</p>}
          {summary.count<summary.total && <p className="mt-3 text-sm">{summary.total-summary.count} na fila para tentar novamente.</p>}
          <button type="button" onClick={()=>dialog.current?.close()} className="mt-5 w-full rounded-xl py-3 font-semibold bg-[#F9412E] text-white cursor-pointer">Fechar</button>
        </>}
      </dialog>
    </div>
  );
}
