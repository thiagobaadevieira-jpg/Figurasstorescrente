import {GifGallery} from './GifGallery';
import {gifProduct} from '../gifProduct';
import {PackButton} from './PackFiles';
import { defaultGridDarkness, gridTone } from '../utils/gridTone';
import { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  CircleHelp,
  Copy,
  Flame,
  Heart,
  Home,
  LayoutGrid,
  Lock,
  LogOut,
  Search,
  Settings,
  Unlock,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { Category, ClientProduct, HomeBanner, Sticker } from '../types';
import { copyStickerAsPng, getStickerPngBlob } from '../utils/stickerPng';
import { BrandLogo } from './BrandLogo';
import { StickerPreview } from './StickerPreview';

function getSafeHref(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

interface ClientCatalogProps {
  clientEmail: string;
  isAdminPreview?: boolean;
  adminToken?: string | null;
  onLogout: () => void;
  onOpenAdmin: () => void;
}

type ClientTab = 'gifs' | 'home' | 'categories' | 'newest' | 'favorites' | 'guide';

interface ToastState {
  sticker: Sticker;
  mode: 'copied' | 'fallback';
}

const FAVORITES_KEY = 'colae_favorites_v1';

const DEFAULT_HOME_BANNER: HomeBanner = {
  imageUrl: null,
  title: 'Figurinhas para Stories',
  subtitle: 'Copie figurinhas em PNG transparente em um clique e cole direto nos seus Stories.',
  ctaLabel: 'Abrir figurinhas',
};

export function ClientCatalog({
  clientEmail,
  isAdminPreview = false,
  adminToken,
  onLogout,
  onOpenAdmin,
}: ClientCatalogProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [homeBanner, setHomeBanner] = useState<HomeBanner>(DEFAULT_HOME_BANNER);
  const [products, setProducts] = useState<ClientProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ClientTab>('home');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [gridDarkness, setGridDarkness] = useState(defaultGridDarkness);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const thumbnail = useRef<HTMLImageElement | null>(null);
  const [preview, setPreview] = useState<Sticker | null>(null);
  const [copying, setCopying] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!preview) return;
    const modal = dialog.current!;
    modal.showModal();
    if (preview.kind !== 'upload') void getStickerPngBlob(preview).catch(() => undefined);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      modal.close();
      document.body.style.overflow = overflow;
    };
  }, [preview]);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);

    api
      .getCatalog(clientEmail, adminToken || undefined)
      .then((data) => {
        if (!active) return;
        setCategories(data.categories);
        setGridDarkness(data.settings?.gridDarkness ?? defaultGridDarkness);
        setStickers(data.stickers);
        setHomeBanner(data.homeBanner || DEFAULT_HOME_BANNER);
        setProducts(Array.isArray(data.products) ? data.products : []);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Não foi possível carregar as figurinhas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clientEmail, adminToken]);

  useEffect(()=>{
    if(activeTab!=='home'||!clientEmail||adminToken||!products.length)return;
    const controller=new AbortController();
    const owned=products.filter(p=>p.unlocked).map(p=>p.id).sort().join(',');
    let pending=false;
    async function check(){
      if(document.hidden||pending)return;
      pending=true;
      try{
        const response=await fetch('/api/client/owned',{headers:{'x-client-email':clientEmail!},signal:controller.signal});
        if(response.status===401)window.dispatchEvent(new Event('client-expired'));
        if(!response.ok)return;
        const ids=await response.json();
        if(Array.isArray(ids)&&ids.sort().join(',')!==owned){
          const data=await api.getCatalog(clientEmail);
          if(!controller.signal.aborted)setProducts(data.products||[]);
        }
      }catch{}finally{pending=false}
    }
    const timer=setInterval(check,30000);
    window.addEventListener('focus',check);
    document.addEventListener('visibilitychange',check);
    return ()=>{controller.abort();clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check)};
  },[activeTab,clientEmail,adminToken,products]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.mode === 'fallback' ? 6500 : 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function toggleFavorite(stickerId: string) {
    setFavorites((prev) => {
      const next = prev.includes(stickerId)
        ? prev.filter((id) => id !== stickerId)
        : [...prev, stickerId];
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  async function handleCopySticker(sticker: Sticker) {
    // Call copyStickerAsPng immediately inside click handler to preserve Safari gesture token
    if (copying) return;
    setCopying(true);
    const result = await copyStickerAsPng(sticker)
      .catch(() => ({ status: 'fallback' as const }))
      .finally(() => setCopying(false));
    setPreview(current => current === sticker ? null : current);
    if (result.status !== 'copied') {
      setToast({ sticker, mode: 'fallback' });
      return;
    }
    setCopiedId(sticker.id);
    setToast({ sticker, mode: result.status });

    window.setTimeout(() => {
      setCopiedId((current) => (current === sticker.id ? null : current));
    }, 1700);

    // Update server copy count quietly
    api
      .recordCopy(sticker.id)
      .then(({ copyCount }) => {
        setStickers((prev) =>
          prev.map((item) => (item.id === sticker.id ? { ...item, copyCount } : item)),
        );
      })
      .catch(() => undefined);
  }

  const stickersByCategory = useMemo(() => {
    const map = new Map<string, Sticker[]>();
    for (const sticker of stickers) {
      const list = map.get(sticker.categoryId) || [];
      list.push(sticker);
      map.set(sticker.categoryId, list);
    }
    return map;
  }, [stickers]);

  useLayoutEffect(() => {
    if (activeTab === 'categories' && selectedCategoryId) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [activeTab, selectedCategoryId]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    if (!normalizedQuery) return categories;
    return categories.filter((cat) => {
      const matchCat =
        cat.name.toLowerCase().includes(normalizedQuery) ||
        cat.description.toLowerCase().includes(normalizedQuery);
      if (matchCat) return true;
      const catStickers = stickersByCategory.get(cat.id) || [];
      return catStickers.some((s) => s.title.toLowerCase().includes(normalizedQuery));
    });
  }, [categories, normalizedQuery, stickersByCategory]);

  const coverList=useMemo(()=>filteredCategories.map(category=>
    categoryImage(category,stickersByCategory.get(category.id)??[])
  ),[filteredCategories,stickersByCategory]);

  useEffect(()=>{
    const home=activeTab==='home';
    if(!coverList.length||(!home&&(activeTab!=='categories'||selectedCategoryId)))return;
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
    if(connection?.saveData)return;
    const count=window.matchMedia('(min-width: 1024px)').matches?6:window.matchMedia('(min-width: 640px)').matches?4:3;
    const urls=(home?coverList.slice(0,count):coverList.slice(3)).filter(Boolean);
    let stopped=false;
    async function warm(){
      // Keep background requests below the priority of visible covers.
      while(!stopped&&urls.length&&!document.hidden){
        const img=new Image();
        img.fetchPriority='low';
        img.decoding='async';
        img.src=urls.shift()!;
        await img.decode().catch(()=>{});
      }
    }
    const timer=window.setTimeout(()=>{void warm()},home?120:350);
    return ()=>{stopped=true;window.clearTimeout(timer)};
  },[activeTab,selectedCategoryId,coverList]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [categories]);

  const bannerPhrases = useMemo(() => {
    const category = categories.find(c => c.name.trim().toLowerCase() === 'frases');
    if (!category) return [];
    return [...(stickersByCategory.get(category.id) ?? [])]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 3);
  }, [categories, stickersByCategory]);

  const newestStickers = useMemo(() => {
    return [...stickers].sort((a, b) => {
      const timeDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      if (a.kind !== b.kind) return a.kind === 'upload' ? -1 : 1;
      return 0;
    }).slice(0, 30);
  }, [stickers]);

  const displayedStickers = useMemo(() => {
    if (activeTab === 'newest') {
      if (!normalizedQuery) return newestStickers;
      return newestStickers.filter(
        (s) =>
          s.title.toLowerCase().includes(normalizedQuery) ||
          (categoryNameMap.get(s.categoryId) || '').toLowerCase().includes(normalizedQuery),
      );
    }
    if (activeTab === 'favorites') {
      const favSet = new Set(favorites);
      return stickers.filter(
        (s) =>
          favSet.has(s.id) &&
          (!normalizedQuery || s.title.toLowerCase().includes(normalizedQuery)),
      );
    }
    if (selectedCategoryId) {
      const list = stickersByCategory.get(selectedCategoryId) || [];
      if (!normalizedQuery) return list;
      return list.filter((s) => s.title.toLowerCase().includes(normalizedQuery));
    }
    if (normalizedQuery) {
      return stickers.filter((s) => s.title.toLowerCase().includes(normalizedQuery));
    }
    return [];
  }, [
    activeTab,
    categoryNameMap,
    favorites,
    newestStickers,
    normalizedQuery,
    selectedCategoryId,
    stickers,
    stickersByCategory,
  ]);


  const renderStickerGrid = (items: Sticker[], showCategoryMeta = false) => (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
      {items.map((sticker) => {
        const isCopied = copiedId === sticker.id;
        const isFav = favorites.includes(sticker.id);
        return (
          <div key={sticker.id} className="group flex flex-col">
            <div className="relative" onContextMenu={(e) => e.preventDefault()}>
              <button
                type="button"
                onClick={(event) => {
                  setToast(null);
                  const image = event.currentTarget.querySelector('img');
                  thumbnail.current = image?.complete && image.naturalWidth ? image : null;
                  setPreview(sticker);
                }}
                aria-haspopup="dialog"
                aria-label={`Ampliar figurinha ${sticker.title}`}
                className={`no-save-callout relative w-full aspect-square rounded-2xl border p-4 sm:p-5 flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E] bg-checker-light border-black/10 ${
                  isCopied
                    ? 'ring-2 ring-[#F9412E] border-[#F9412E]'
                    : 'hover:border-[#F9412E]/55'
                }`}
              >
                <div className="w-full h-full transition-transform duration-150 group-hover:scale-[1.04]">
                  <StickerPreview sticker={sticker} />
                </div>

                {/* Preview hint */}
                <span
                  className={`pointer-events-none absolute inset-x-3 bottom-3 py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 ${
                    isCopied
                      ? 'bg-[#F9412E] text-white opacity-100 translate-y-0'
                      : 'bg-[#2C081C]/90 text-white opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
                  }`}
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copiada!</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-3.5 h-3.5" />
                      <span>Ampliar</span>
                    </>
                  )}
                </span>
              </button>

              {/* Favorite toggle (touch-friendly target) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(sticker.id);
                }}
                aria-label={isFav ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                className={`absolute top-2 right-2 w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E] ${
                  isFav
                    ? 'bg-[#F9412E] text-white'
                      : 'bg-white/85 text-[#6E5A65] hover:bg-white hover:text-[#F9412E] border border-[#4A0D2E]/10'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
              </button>
            </div>

            <div className="mt-1 px-1">
              <div className="flex items-center justify-center">
                <p className="text-xs font-medium text-[#2C081C] text-center truncate">{sticker.title}</p>
                
              </div>
              {showCategoryMeta && (
                <p className="text-xs text-[#7A6671] truncate mt-0.5">
                  {categoryNameMap.get(sticker.categoryId) || 'Coleção'}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div style={gridTone(gridDarkness)} className="min-h-screen flex flex-col bg-[#FCFBF9] text-[#2C081C]">
      {/* Strict 3-zone Top Bar Contract (compact on mobile; bottom tab bar handles mobile nav) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-[#FCFBF9]/95 backdrop-blur-md border-b border-[#4A0D2E]/8">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setSelectedCategoryId(null);
              setSearchQuery('');
            }}
            className="inline-flex items-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E] rounded-lg"
          >
            <BrandLogo size="sm" />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setSelectedCategoryId(null);
                setSearchQuery('');
              }}
              className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'home'
                  ? 'text-[#4A0D2E] font-semibold border-b-2 border-[#F9412E]'
                  : 'text-[#6E5A65] hover:text-[#4A0D2E]'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('categories');
                setSelectedCategoryId(null);
              }}
              className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'categories'
                  ? 'text-[#4A0D2E] font-semibold border-b-2 border-[#F9412E]'
                  : 'text-[#6E5A65] hover:text-[#4A0D2E]'
              }`}
            >
              Categorias
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('newest');
                setSelectedCategoryId(null);
                setSearchQuery('');
              }}
              className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'newest'
                  ? 'text-[#4A0D2E] font-semibold border-b-2 border-[#F9412E]'
                  : 'text-[#6E5A65] hover:text-[#4A0D2E]'
              }`}
            >
              Novidades
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('favorites');
                setSelectedCategoryId(null);
              }}
              className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'favorites'
                  ? 'text-[#4A0D2E] font-semibold border-b-2 border-[#F9412E]'
                  : 'text-[#6E5A65] hover:text-[#4A0D2E]'
              }`}
            >
              Favoritas
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('guide');
                setSelectedCategoryId(null);
              }}
              className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'guide'
                  ? 'text-[#4A0D2E] font-semibold border-b-2 border-[#F9412E]'
                  : 'text-[#6E5A65] hover:text-[#4A0D2E]'
              }`}
            >
              Como colar
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isAdminPreview ? (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#4A0D2E] text-white text-xs sm:text-sm font-medium hover:bg-[#3A0924] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Voltar ao Admin</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-[#4A0D2E]/15 bg-white text-xs sm:text-sm font-medium text-[#4A0D2E] hover:bg-[#FAF6F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-10 pb-24">
        {loading ? (
          <div className="space-y-6">
            <div className="h-8 w-64 rounded-lg bg-[#EDE8E2] animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-64 rounded-2xl bg-[#F2EDE7] animate-pulse" />
              ))}
            </div>
          </div>
        ) : loadError ? (
          <div className="max-w-md mx-auto text-center py-16 space-y-4">
            <h2 className="font-display font-bold text-xl text-[#4A0D2E]">
              Não foi possível abrir a biblioteca
            </h2>
            <p className="text-sm text-[#6E5A65]">{loadError}</p>
            <button
              type="button"
              onClick={onLogout}
              className="px-5 py-2.5 rounded-xl bg-[#F9412E] text-white text-sm font-semibold hover:bg-[#E13220] transition-colors cursor-pointer"
            >
              Entrar novamente
            </button>
          </div>
        ) : activeTab === 'gifs' ? (
          <GifGallery token={adminToken||undefined} back={()=>setActiveTab('home')}/>
        ) : activeTab === 'home' ? (
          /* Home View — Fixed Figurinhas Banner + Store Products Showcase */
          <div className="space-y-8">
            <div>
              <p className="text-xs font-medium text-[#7A6671] mb-1">
                Acesso ativo · {clientEmail}
              </p>
              <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#4A0D2E] tracking-tight">
                Seus conteúdos
              </h1>
            </div>

            <section className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-3 auto-rows-fr items-stretch gap-2.5 sm:gap-6">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('categories');
                  setSelectedCategoryId(null);
                  setSearchQuery('');
                }}
                className={`group w-full min-w-0 self-stretch aspect-[5/6] text-left rounded-xl sm:rounded-3xl overflow-hidden border border-[#4A0D2E]/12 hover:border-[#F9412E]/60 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E] block bg-[#2C081C]`}
              >
                <div className="relative w-full h-full text-center bg-gradient-to-br from-[#4A0D2E] via-[#35061F] to-[#210213] text-white [container-type:inline-size]">
                  {homeBanner.imageUrl ? (
                    <HomeCover key={homeBanner.imageUrl} src={homeBanner.imageUrl} tiny={homeBanner.tiny} alt={homeBanner.title || "Figurinhas para Stories"} priority contain />
                  ) : (
                    <div className="absolute inset-x-0 top-[13%] bottom-[39%] flex flex-col items-center justify-center [overflow-wrap:anywhere]">
                    <h2 className="w-[88%] font-display font-extrabold text-[9.6cqw] leading-[1.04] tracking-tight text-balance">
                      {homeBanner.title}
                    </h2>
                    {bannerPhrases.length > 0 && (
                      <div aria-hidden="true" className="mt-[4cqw] flex justify-center gap-[2.7cqw] w-full">
                        {bannerPhrases.map(stk => (
                          <div key={stk.id} className="w-[23cqw] h-[23cqw] rounded-[4cqw] bg-white/10 border border-white/20 p-[1.5cqw]">
                            <MiniSticker sticker={stk} />
                          </div>
                        ))}
                      </div>
                    )}
                    </div>
                  )}
                  {!homeBanner.imageUrl && <CardDescription text={homeBanner.subtitle} />}
                  <CardControls unlocked label={homeBanner.ctaLabel || 'Abrir figurinhas'} />
                </div>
              </button>
                  {products.map((product,index) => {
                    const isUnlocked = product.unlocked;
                    const price = isUnlocked ? '' : offerPrice(product.priceLabel);
                    const safeSalesHref = getSafeHref(product.salesUrl);
                    const safeAccessHref = getSafeHref(product.accessUrl);

                    const cardInner = (
                      <span className="relative isolate flex flex-1 w-full flex-col items-center justify-between overflow-hidden bg-gradient-to-br from-[#4A0D2E] to-[#240616] text-white [container-type:inline-size]">
                        {product.coverUrl ? (
                          <HomeCover key={product.coverUrl} src={product.coverUrl} alt={product.title} tiny={product.tiny} priority={index<3} />
                        ) : (
                          <span className={`absolute inset-x-[8%] top-[17%] ${product.description ? "bottom-[39%]" : "bottom-[20%]"} flex flex-col justify-center gap-3 [overflow-wrap:anywhere]`}>
                            <span className="font-display text-[8cqw] font-bold leading-tight line-clamp-3">{product.title}</span>
                          </span>
                        )}
                        {product.description && <CardDescription text={product.description} overlay={!!product.coverUrl} />}
                        <CardControls price={price} unlocked={isUnlocked} label={isUnlocked ? (product.id===gifProduct?'Abrir GIFs':product.postCta || 'Acessar Pack') : 'Liberar acesso'} />
                      </span>
                    );

                    const cardClasses =
                      'group w-full min-w-0 self-stretch text-center rounded-xl sm:rounded-3xl bg-[#2C081C] border border-[#4A0D2E]/10 hover:border-[#F9412E]/55 transition-colors duration-200 overflow-hidden flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E]';

                    if(isUnlocked&&product.id===gifProduct)return <button type="button" key={product.id} className={cardClasses} onClick={()=>{setActiveTab('gifs');window.scrollTo(0,0)}}>{cardInner}</button>
                    if (isUnlocked && product.accessType === 'category' && product.linkedCategoryId) {
                      return (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => {
                            setActiveTab('categories');
                            setSelectedCategoryId(product.linkedCategoryId || null);
                            setSearchQuery('');
                          }}
                          className={cardClasses}
                        >
                          {cardInner}
                        </button>
                      );
                    }

                    if(isUnlocked&&!safeAccessHref)return (
                      <PackButton key={product.id} product={product.id} title={product.title} email={clientEmail}
                        token={adminToken||undefined} styleClass={cardClasses}>{cardInner}</PackButton>
                    );
                    if(!isUnlocked && safeSalesHref && product.videoFile && /^[a-f0-9-]{36}\.mp4$/.test(product.videoFile)){
                      return <PromoCard price={price} key={product.id} file={product.videoFile} title={product.title} checkout={safeSalesHref} classes={cardClasses}>{cardInner}</PromoCard>
                    }
                    const targetHref = isUnlocked ? safeAccessHref || safeSalesHref : safeSalesHref;
                    if (targetHref) {
                      return (
                        <a
                          key={product.id}
                          href={targetHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cardClasses}
                        >
                          {cardInner}
                        </a>
                      );
                    }

                    return (
                      <div key={product.id} className={cardClasses}>
                        {cardInner}
                      </div>
                    );
                  })}
              </div>
            </section>
          </div>
        ) : activeTab === 'guide' ? (
          /* Guide View: Como colar nos Stories */
          <div className="max-w-3xl">
            <h1 className="font-display font-extrabold text-3xl text-[#4A0D2E]">
              Como colar nos Stories do Instagram
            </h1>
            <p className="mt-2 text-base text-[#6E5A65]">
              Todas as figurinhas da Colaê são copiadas em PNG com fundo transparente para se integrarem perfeitamente às suas fotos e vídeos.
            </p>

            <div className="mt-8 space-y-6">
              <div className="p-6 rounded-2xl bg-white border border-[#4A0D2E]/10 flex gap-5">
                <span className="font-display font-extrabold text-2xl text-[#F9412E] tabular-nums shrink-0">
                  01
                </span>
                <div>
                  <h2 className="font-display font-bold text-lg text-[#4A0D2E]">
                    Toque na figurinha desejada
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#6E5A65]">
                    Escolha uma categoria e clique diretamente na figurinha. A confirmação &ldquo;Copiada!&rdquo; mostra que o PNG já está na área de transferência.
                  </p>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-white border border-[#4A0D2E]/10 flex gap-5">
                <span className="font-display font-extrabold text-2xl text-[#F9412E] tabular-nums shrink-0">
                  02
                </span>
                <div>
                  <h2 className="font-display font-bold text-lg text-[#4A0D2E]">
                    Abra os Stories e toque em Texto (Aa)
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#6E5A65]">
                    No iPhone (iOS), o Instagram costuma exibir o botão &ldquo;Adicionar figurinha&rdquo; automaticamente ou você pode tocar em &ldquo;Colar&rdquo; dentro da ferramenta de texto. No Android, use o teclado (Gboard / Samsung) na aba de área de transferência.
                  </p>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-white border border-[#4A0D2E]/10 flex gap-5">
                <span className="font-display font-extrabold text-2xl text-[#F9412E] tabular-nums shrink-0">
                  03
                </span>
                <div>
                  <h2 className="font-display font-bold text-lg text-[#4A0D2E]">
                    Ajuste posição, tamanho e publique
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-[#6E5A65]">
                    Redimensione com dois dedos, combine várias figurinhas da mesma categoria e publique seu Story com identidade visual profissional.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('categories')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F9412E] text-white text-sm font-semibold hover:bg-[#E13220] transition-colors cursor-pointer"
              >
                <span>Voltar para as categorias</span>
              </button>
            </div>
          </div>
        ) : activeTab === 'newest' ? (
          /* Novidades View — Latest PNG stickers sorted newest-first */
          <div className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#4A0D2E]">
                  Novidades
                </h1>
                <p className="mt-1 text-sm text-[#6E5A65] tabular-nums">
                  {displayedStickers.length}{' '}
                  {displayedStickers.length === 1 ? 'figurinha recente' : 'figurinhas recentes'} · Recém-adicionadas prontas para copiar
                </p>
              </div>

            </div>

            <div className="sticky top-[52px] md:top-16 z-20 flex flex-col items-start gap-2 bg-[#FCFBF9] py-2">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-[#8E7784] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar nas novidades..."
                  className="w-full h-10 pl-10 pr-3 rounded-xl bg-white border border-[#4A0D2E]/14 text-sm text-[#2C081C] placeholder:text-[#9E8B95] focus:outline-none focus:border-[#F9412E]"
                />
              </div>

            </div>

            {displayedStickers.length === 0 ? (
              <div className="py-16 text-center rounded-2xl bg-white border border-[#4A0D2E]/10 px-6">
                <p className="font-display font-bold text-lg text-[#4A0D2E]">
                  Nenhuma novidade encontrada
                </p>
                <p className="mt-1.5 text-sm text-[#6E5A65]">
                  Tente outro termo ou explore todas as categorias.
                </p>
              </div>
            ) : (
              renderStickerGrid(displayedStickers, true)
            )}
          </div>
        ) : activeTab === 'favorites' ? (
          /* Favorites View */
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#4A0D2E]">
                  Suas figurinhas favoritas
                </h1>
                <p className="mt-1 text-sm text-[#6E5A65] tabular-nums">
                  {displayedStickers.length}{' '}
                  {displayedStickers.length === 1 ? 'figurinha salva' : 'figurinhas salvas'} · Toque para ampliar e copiar
                </p>
              </div>

            </div>

            {displayedStickers.length === 0 ? (
              <div className="py-16 text-center rounded-2xl bg-white border border-[#4A0D2E]/10 px-6">
                <p className="font-display font-bold text-lg text-[#4A0D2E]">
                  Nenhuma figurinha favoritada ainda
                </p>
                <p className="mt-1.5 text-sm text-[#6E5A65]">
                  Toque no coração em qualquer figurinha para deixar suas preferidas sempre à mão.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('categories')}
                  className="mt-5 px-5 py-2.5 rounded-xl bg-[#F9412E] text-white text-sm font-semibold hover:bg-[#E13220] transition-colors cursor-pointer"
                >
                  Explorar categorias
                </button>
              </div>
            ) : (
              renderStickerGrid(displayedStickers)
            )}
          </div>
        ) : selectedCategory ? (
          /* Inside Category View — Shows all PNG stickers, click copies PNG */
          <div className="space-y-6">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2 text-sm text-[#6E5A65]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId(null);
                    setSearchQuery('');
                  }}
                  className="inline-flex items-center gap-1.5 font-medium text-[#4A0D2E] hover:text-[#F9412E] transition-colors min-h-[40px] pr-2 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Categorias</span>
                </button>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-[#6E5A65] truncate">{selectedCategory.name}</span>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div>
                  <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#4A0D2E]">
                    {selectedCategory.name}
                  </h1>
                  <p className="mt-1 text-sm text-[#6E5A65]">
                    {selectedCategory.description} ·{' '}
                    <span className="tabular-nums font-medium text-[#4A0D2E]">
                      {displayedStickers.length}{' '}
                      {displayedStickers.length === 1 ? 'figurinha' : 'figurinhas'}
                    </span>{' '}
                    · Toque para ampliar e copiar
                  </p>
                </div>

              </div>
            </div>

            <div className="sticky top-[52px] md:top-16 z-20 flex flex-col items-start gap-2 bg-[#FCFBF9] py-2">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-[#8E7784] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar nesta categoria..."
                  className="w-full h-10 pl-10 pr-3 rounded-xl bg-white border border-[#4A0D2E]/14 text-sm text-[#2C081C] placeholder:text-[#9E8B95] focus:outline-none focus:border-[#F9412E]"
                />
              </div>

            </div>

            {displayedStickers.length === 0 ? (
              <div className="py-16 text-center rounded-2xl bg-white border border-[#4A0D2E]/10 px-6">
                <p className="font-display font-bold text-lg text-[#4A0D2E]">
                  {normalizedQuery
                    ? 'Nenhuma figurinha encontrada para esta busca'
                    : 'Esta categoria ainda não possui figurinhas'}
                </p>
                <p className="mt-1.5 text-sm text-[#6E5A65]">
                  {normalizedQuery
                    ? 'Tente outro termo ou limpe a busca.'
                    : 'Em breve novas figurinhas em PNG serão adicionadas pelo administrador.'}
                </p>
              </div>
            ) : (
              renderStickerGrid(displayedStickers)
            )}
          </div>
        ) : (
          /* Categories Home View */
          <div className="space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
              <div>
                <p className="text-xs font-medium text-[#7A6671] mb-1.5">
                  Acesso ativo · {clientEmail}
                </p>
                <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#4A0D2E] tracking-tight">
                  Escolha uma categoria
                </h1>
                <p className="mt-1.5 text-sm sm:text-base text-[#6E5A65]">
                  Abra a pasta desejada e toque na figurinha para ampliar e copiar o PNG direto para seus Stories.
                </p>
              </div>

              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-[#8E7784] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar categoria ou figurinha..."
                  className="w-full h-11 pl-11 pr-9 rounded-xl bg-white border border-[#4A0D2E]/15 text-sm text-[#2C081C] placeholder:text-[#9E8B95] focus:outline-none focus:border-[#F9412E] focus:ring-3 focus:ring-[#F9412E]/12 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8E7784] hover:text-[#4A0D2E] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Category Cards Grid */}
            <section>
            {filteredCategories.length === 0 ? (
              <div className="py-16 text-center rounded-2xl bg-white border border-[#4A0D2E]/10 px-6">
                <p className="font-display font-bold text-lg text-[#4A0D2E]">
                  Nenhuma categoria encontrada
                </p>
                <p className="mt-1 text-sm text-[#6E5A65]">
                  Tente buscar por outro termo ou explore todas as categorias.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                {filteredCategories.map((category,index) => {
                  const samples = stickersByCategory.get(category.id) ?? [];
                  return (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(category.id);
                        setSearchQuery('');
                      }}
                      className="group text-left rounded-2xl bg-white border border-[#4A0D2E]/10 hover:border-[#F9412E]/50 transition-all duration-200 overflow-hidden flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E]"
                    >
                      <div className={category.coverUrl ? 'w-full shrink-0' : 'aspect-[8/5] sm:aspect-auto sm:h-48 w-full bg-[#1E121A] overflow-hidden'}>
                        {category.coverUrl ? (
                          <CategoryImage key={category.coverUrl} src={categoryCoverSrc(category.coverUrl)} alt={'Capa de '+category.name} early={index<3} />
                        ) : samples.length ? (
                          <CategoryMontage key={coverList[index]} src={coverList[index]} early={index<3} items={samples.slice(0,6)} />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-sm text-white/60">Sem figurinhas</div>
                        )}
                      </div>
                      <div className="p-3 sm:p-5 w-full min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="font-display font-bold text-sm sm:text-lg text-[#4A0D2E] group-hover:text-[#F9412E] transition-colors break-words min-w-0 sm:truncate">
                            {category.name}
                          </h2>
                          <ChevronRight className="w-4 h-4 text-[#9E8B95] group-hover:text-[#F9412E] group-hover:translate-x-0.5 transition-all shrink-0" />
                        </div>
                        <p className="mt-1 text-xs sm:text-sm text-[#6E5A65] line-clamp-3 sm:line-clamp-2">
                          {category.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            </section>

            {/* Instant sticker results when user searches on the home screen */}
            {normalizedQuery && displayedStickers.length > 0 && (
              <section className="pt-4 border-t border-[#4A0D2E]/8 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="font-display font-bold text-xl text-[#4A0D2E]">
                    Figurinhas encontradas ({displayedStickers.length})
                  </h2>
                  <span className="text-xs text-[#6E5A65]">Toque para ampliar e copiar</span>
                </div>
                {renderStickerGrid(displayedStickers)}
              </section>
            )}
          </div>
        )}
      </main>

      {preview && (
        <dialog
          ref={dialog}
          aria-labelledby="preview-title"
          onCancel={() => setPreview(null)}
          onClick={event => {
            if (event.target === event.currentTarget) setPreview(null);
          }}
          className="m-auto w-[min(94vw,36rem)] max-w-none max-h-[94dvh] rounded-3xl bg-white text-[#4A0D2E] shadow-2xl backdrop:bg-black/60"
        >
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id="preview-title" className="font-display font-bold text-lg truncate">{preview.title}</h2>
              <button type="button" aria-label="Fechar prévia" onClick={() => setPreview(null)}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#EFEAE4] cursor-pointer">
                <X size={20} />
              </button>
            </div>
            <div className="rounded-2xl bg-checker-light">
              <div className="h-[min(55dvh,82vw,32rem)] p-3">
                {preview.kind === 'upload' && preview.imageUrl ? (
                  <UploadPreview key={preview.id} sticker={preview} thumbnail={thumbnail.current} />
                ) : <StickerPreview sticker={preview} />}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" disabled={copying} onClick={() => handleCopySticker(preview)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#F9412E] text-white font-bold h-12 cursor-pointer disabled:opacity-60">
                <Copy size={18} /> {copying ? 'Copiando…' : 'Copiar PNG'}
              </button>
            </div>
          </div>
        </dialog>
      )}

      {/* Non-intrusive copy confirmation toast (positioned above mobile bottom nav; copy-only, no download) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 inset-x-4 sm:left-auto sm:right-6 sm:w-[400px] z-50"
        >
          <div className="rounded-2xl bg-[#2C081C] text-white px-4 py-3.5 shadow-xl border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#F9412E] flex items-center justify-center shrink-0">
                {toast.mode === 'copied' ? (
                  <Check className="w-4 h-4 text-white" />
                ) : (
                  <Copy className="w-4 h-4 text-white" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {toast.mode === 'copied'
                    ? `"${toast.sticker.title}" copiada!`
                    : 'Não foi possível copiar nesta janela'}
                </p>
                <p className="text-xs text-white/70">
                  {toast.mode === 'copied'
                    ? 'Abra os Stories do Instagram e toque em Colar.'
                    : 'Permita o acesso à área de transferência ou abra no Safari/Chrome para copiar.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {toast.mode === 'fallback' && (
                <button
                  type="button"
                  onClick={() => handleCopySticker(toast.sticker)}
                  className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  Tentar copiar
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Fechar aviso"
                className="p-1.5 rounded-lg text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (5 tabs) */}
      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#4A0D2E]/10 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-[60px] items-center">
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setSelectedCategoryId(null);
              setSearchQuery('');
            }}
            aria-current={activeTab === 'home' ? 'page' : undefined}
            className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'home'
                ? 'text-[#F9412E]'
                : 'text-[#7A6671] active:text-[#4A0D2E]'
            }`}
          >
            <Home className="w-[20px] h-[20px]" strokeWidth={activeTab === 'home' ? 2.3 : 1.8} />
            <span className={`text-[10px] leading-none whitespace-nowrap ${activeTab === 'home' ? 'font-bold' : 'font-medium'}`}>
              Home
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('categories');
              setSelectedCategoryId(null);
            }}
            aria-current={activeTab === 'categories' ? 'page' : undefined}
            className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'categories'
                ? 'text-[#F9412E]'
                : 'text-[#7A6671] active:text-[#4A0D2E]'
            }`}
          >
            <LayoutGrid className="w-[20px] h-[20px]" strokeWidth={activeTab === 'categories' ? 2.3 : 1.8} />
            <span className={`text-[10px] leading-none whitespace-nowrap ${activeTab === 'categories' ? 'font-bold' : 'font-medium'}`}>
              Categorias
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('newest');
              setSelectedCategoryId(null);
              setSearchQuery('');
            }}
            aria-current={activeTab === 'newest' ? 'page' : undefined}
            className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'newest'
                ? 'text-[#F9412E]'
                : 'text-[#7A6671] active:text-[#4A0D2E]'
            }`}
          >
            <Flame className="w-[20px] h-[20px]" strokeWidth={activeTab === 'newest' ? 2.3 : 1.8} />
            <span className={`text-[10px] leading-none whitespace-nowrap ${activeTab === 'newest' ? 'font-bold' : 'font-medium'}`}>
              Novidades
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('favorites');
              setSelectedCategoryId(null);
            }}
            aria-current={activeTab === 'favorites' ? 'page' : undefined}
            className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'favorites'
                ? 'text-[#F9412E]'
                : 'text-[#7A6671] active:text-[#4A0D2E]'
            }`}
          >
            <Heart
              className={`w-[20px] h-[20px] ${activeTab === 'favorites' ? 'fill-current' : ''}`}
              strokeWidth={activeTab === 'favorites' ? 2.2 : 1.8}
            />
            <span className={`text-[10px] leading-none whitespace-nowrap ${activeTab === 'favorites' ? 'font-bold' : 'font-medium'}`}>
              Favoritas
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('guide');
              setSelectedCategoryId(null);
            }}
            aria-current={activeTab === 'guide' ? 'page' : undefined}
            className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
              activeTab === 'guide'
                ? 'text-[#F9412E]'
                : 'text-[#7A6671] active:text-[#4A0D2E]'
            }`}
          >
            <CircleHelp className="w-[20px] h-[20px]" strokeWidth={activeTab === 'guide' ? 2.3 : 1.8} />
            <span className={`text-[10px] leading-none whitespace-nowrap ${activeTab === 'guide' ? 'font-bold' : 'font-medium'}`}>
              Como colar
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}

function UploadPreview({sticker, thumbnail}: {sticker: Sticker; thumbnail: HTMLImageElement | null}) {
  const [url, setUrl] = useState('');
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    // Share the full-resolution PNG promise with the copy button.
    getStickerPngBlob(sticker).then(blob => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [sticker]);

  return (
    <div className="relative h-full w-full" aria-busy={!ready && !failed}>
      {!ready && (thumbnail
        ? <canvas aria-hidden="true" className="w-full h-full object-contain"
            width={thumbnail.naturalWidth} height={thumbnail.naturalHeight}
            ref={node => { node?.getContext('2d')?.drawImage(thumbnail, 0, 0); }} />
        : <StickerPreview sticker={sticker} />)}
      {url && <img src={url} alt={sticker.title} draggable={false}
        onLoad={() => setReady(true)} onError={() => setFailed(true)}
        className={`absolute inset-0 h-full w-full object-contain ${ready ? 'opacity-100' : 'opacity-0'}`} />}
      {failed && <span role="status" className="absolute bottom-1 inset-x-2 rounded-lg bg-white/95 p-2 text-center text-xs">Não foi possível ampliar. Feche e abra novamente para tentar outra vez.</span>}
    </div>
  );
}

function offerPrice(raw?:string){
  const value=(raw||'').trim().replace(/^R\$\s*/i,'').trim()
  if(!value)return ''
  const amount=Number(value.includes(',')?value.replace(/\./g,'').replace(',','.'):value)
  return ' • '+(Number.isFinite(amount)?'R$ '+amount.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):value)
}

function CardControls({unlocked, label, price=''}: {price?:string; unlocked: boolean; label: string}) {
  return (
    <span className="absolute inset-0 flex flex-col items-center justify-between pt-[4cqw] pb-[5.5cqw] text-white">
      <span className={`inline-flex h-[11cqw] w-[82%] sm:h-[9cqw] sm:w-[60%] items-center justify-center gap-[1.6cqw] rounded-full border sm:border-2 text-[5cqw] sm:text-[3.8cqw] leading-tight font-bold uppercase backdrop-blur-md ${unlocked ? 'bg-emerald-950/80 border-emerald-400' : 'bg-[#48182D]/85 border-[#F97560]'}`}>
        {unlocked ? <Unlock className="size-[5cqw] text-emerald-300" /> : <Lock className="size-[5cqw] text-[#FF8871]" />}
        {unlocked ? 'Acesso liberado' : 'Acesso bloqueado'}
      </span>
      <span className={`inline-flex h-[16cqw] sm:h-[13.5cqw] items-center justify-center rounded-[3.5cqw] ${price ? 'w-[91%] gap-[1.6cqw] px-[1cqw] text-[5cqw]' : 'w-[91%] sm:w-[78%] gap-[3cqw] px-[3cqw] text-[6.3cqw] sm:text-[5.4cqw]'} leading-snug font-display font-bold transition-colors  ${unlocked ? 'bg-emerald-700 text-white group-hover:bg-emerald-800 group-focus-visible:bg-emerald-800' : 'bg-[#F9412E] group-hover:bg-[#E13220] group-focus-visible:bg-[#E13220]'}`}>
        <span className="truncate">{label}{price}</span>
        <ArrowRight className="size-[6cqw] shrink-0 transition-transform group-hover:translate-x-0.5 group-focus-visible:translate-x-0.5" />
      </span>
    </span>
  );
}

function HomeCover({src,alt,tiny,priority,contain=false}:{
  src:string;alt:string;tiny?:string;priority:boolean;contain?:boolean
}){
  const [loaded,setLoaded]=useState(false);
  const [fallback,setFallback]=useState(0);
  const file=src.match(/^\/uploads\/((?:prod|banner)-[a-f0-9]{8}-[a-f0-9]\.(?:png|jpe?g|webp|avif))$/i)?.[1];
  const [width,setWidth]=useState(()=>window.matchMedia('(max-width: 639px)').matches?400:800);
  useEffect(()=>{
    const media=window.matchMedia('(max-width: 639px)');
    const resize=()=>setWidth(media.matches?400:800);
    media.addEventListener('change',resize);
    return ()=>media.removeEventListener('change',resize);
  },[]);
  const art=file && !fallback ? '/preview/art-v2/'+width+'/'+file : '';
  const optimized=src.replace(/^\/uploads\/(?=(prod|banner)-)/,'/preview/home/');
  return <span className={`absolute inset-0 overflow-hidden pointer-events-none ${contain?'':'-z-10'}`}>
    {!loaded && (tiny
      ? <img src={'data:image/webp;base64,'+tiny} alt="" className="absolute inset-0 w-full h-full object-cover blur-md scale-110"/>
      : <span className="absolute inset-0 grid place-items-center px-6 bg-gradient-to-br from-[#682245] to-[#29091f] motion-safe:animate-pulse text-center text-xl font-bold text-white">{alt}</span>)}
    <img src={art||(fallback===2?src:optimized)} alt={alt} draggable={false}
      loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'} decoding="async"
      onLoad={()=>setLoaded(true)} onError={()=>setFallback(n=>Math.min(2,n+1))}
      className={`absolute inset-0 w-full h-full motion-safe:transition-opacity duration-100 ${contain?'object-contain':'object-cover'} ${loaded?'opacity-100':'opacity-0'}`}/>
  </span>
}

function CardDescription({text,overlay=false}:{text:string;overlay?:boolean}){
  return (
    <span className="absolute inset-x-0 top-1/2 bottom-0 pointer-events-none">
      {overlay && <span aria-hidden="true" className="absolute inset-x-0 -top-[16%] bottom-0 bg-gradient-to-t from-black/80 via-black/70 via-[62%] to-transparent" />}
      <span className="absolute top-[28%] inset-x-[3%] sm:inset-x-[8%] h-[2.76em] text-center text-white text-[5.1cqw] leading-tight sm:text-[4.4cqw] sm:leading-[1.38]">
        <span className="line-clamp-2 whitespace-pre-wrap text-balance [overflow-wrap:anywhere]">{text}</span>
      </span>
    </span>
  );
}

function categoryImage(category:Category,items:Sticker[]){
  if(category.coverUrl)return categoryCoverSrc(category.coverUrl);
  const first=items.slice(0,6);
  if(!first.length||first.some(item=>item.kind!=='upload'))return '';
  const version=first.map(item=>item.imageUrl||item.id).join(',');
  return '/preview/mosaic/'+encodeURIComponent(category.id)+'.webp?v='+encodeURIComponent(version);
}

function categoryCoverSrc(url:string){
  return /^\/uploads\/category-[\w-]+\.webp$/.test(url) ? url+'?fit=natural' : url;
}

function CategoryImage({src,alt,early,onError}:{src:string;alt:string;early:boolean;onError?:()=>void}){
  const ref=useRef<HTMLImageElement>(null);
  useEffect(()=>{
    const image=ref.current;
    if(early||!image||!('IntersectionObserver' in window))return;
    const observer=new IntersectionObserver(([entry])=>{
      if(entry?.isIntersecting){
        image.fetchPriority='high';
        image.loading='eager';
        observer.disconnect();
      }
    },{rootMargin:'100px 0px'});
    observer.observe(image);
    return ()=>observer.disconnect();
  },[src,early]);
  return <img ref={ref} src={src} alt={alt} loading={early?'eager':'lazy'}
    fetchPriority={early?'high':'auto'} decoding="async" onError={onError}
    className={alt?'block w-full h-auto':'w-full h-full object-contain bg-checker-light'}/>;
}

function CategoryMontage({src,items,early}:{src:string;items:Sticker[];early:boolean}){
  const [failed,setFailed]=useState(false);
  if(!failed&&src)return <CategoryImage src={src} alt="" early={early} onError={()=>setFailed(true)}/>;
  return <div aria-hidden="true" className="grid grid-cols-3 grid-rows-2 h-full w-full gap-x-3 gap-y-2 px-3 py-2 bg-checker-light">
    {Array.from({length:6},(_,i)=>{
      const shift=3%items.length===0?Math.floor(i/3):0;
      return <div key={i} className="min-w-0 min-h-0"><StickerPreview sticker={items[(i+shift)%items.length]} /></div>;
    })}
  </div>;
}

function MiniSticker({sticker}:{sticker:Sticker}){
  const [failed,setFailed]=useState(false);
  if(failed||!sticker.imageUrl?.startsWith('/uploads/'))return <StickerPreview sticker={sticker}/>;
  return <img src={sticker.imageUrl.replace('/uploads/','/preview/mini/')} alt="" draggable={false}
    decoding="async" onError={()=>setFailed(true)} className="w-full h-full object-contain"/>;
}

function PromoCard({price,file,title,checkout,classes,children}:{price:string;file:string;title:string;checkout:string;classes:string;children:React.ReactNode}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [open,setOpen]=useState(false)
  const [failed,setFailed]=useState(false)
  const video=useRef<HTMLVideoElement>(null)
  const [paused,setPaused]=useState(false)
  useEffect(()=>{
    if(open)video.current?.play().catch(()=>setPaused(true))
  },[open])
  return <>
    <button type="button" className={classes} aria-haspopup="dialog" onClick={event=>{
      if(dialog.current)dialog.current.dataset.keyboard=String(event.detail===0)
      setFailed(false)
      setPaused(false)
      setOpen(true)
      dialog.current?.showModal()
    }}>{children}</button>
    <dialog ref={dialog} aria-label={title}
      onKeyDown={e=>{if(e.key==='Tab')e.currentTarget.dataset.keyboard='true'}}
      onPointerDown={e=>{e.currentTarget.dataset.keyboard='false'}} onClose={()=>setOpen(false)}
      onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}
      className="group/promo m-auto rounded-2xl bg-[#26051a] text-white backdrop:bg-black/75 w-[min(92vw,400px,48dvh)] p-0">
      <button type="button" aria-label="Fechar" onClick={()=>dialog.current?.close()} className="absolute z-10 top-0 right-0 size-11 appearance-none border-0 bg-transparent [-webkit-tap-highlight-color:transparent] focus:outline-none group-data-[keyboard=true]/promo:focus:ring-2 group-data-[keyboard=true]/promo:focus:ring-inset group-data-[keyboard=true]/promo:focus:ring-white flex justify-end items-start pt-1 pr-2.5 text-2xl leading-none text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">×</button>
      {open && (failed?<p className="px-4 py-16 text-center">Vídeo indisponível. Você pode continuar para a página de compra.</p>:
        <button type="button" className="relative block w-full" aria-label={paused?'Reproduzir vídeo':'Pausar vídeo'}
          onClick={()=>{
            const player=video.current
            if(!player)return
            if(player.paused)player.play().catch(()=>setPaused(true))
            else player.pause()
          }}>
        <video ref={video} className="block aspect-[9/16] w-full object-contain" playsInline
          onPlaying={()=>setPaused(false)} onPause={()=>setPaused(true)} onError={()=>setFailed(true)}
          src={'https://gahyugxpiquwjldfyail.supabase.co/storage/v1/object/public/colae-promo/'+file}/>
        {paused && <span className="absolute inset-0 grid place-items-center text-white font-bold drop-shadow-lg">Toque para reproduzir</span>}
        </button>)}
      <a href={checkout} target="_blank" rel="noopener noreferrer" onClick={()=>dialog.current?.close()}
        className="flex items-center justify-center gap-2 m-3 p-3 rounded-xl bg-[#F9412E] hover:bg-[#E13220] font-bold text-center">Comprar agora{price} <ArrowRight size={18}/></a>
    </dialog>
  </>
}
