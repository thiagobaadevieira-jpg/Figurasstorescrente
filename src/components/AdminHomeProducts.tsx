import {PackButton,PackFiles,uploadPngs} from './PackFiles';
import {CaktoPanel} from './CaktoPanel';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FlaskConical,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  Webhook,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { Category, HomeBanner, StoreProduct, WebhookLog } from '../types';

interface AdminHomeProductsProps {
  adminToken: string;
  homeBanner: HomeBanner;
  products: StoreProduct[];
  categories: Category[];
  webhookLogs: WebhookLog[];
  onRefresh: () => Promise<void>;
  onNotice: (type: 'ok' | 'error', text: string) => void;
}

function formatDateTime(iso: string): string {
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

export function AdminHomeProducts({
  adminToken,
  homeBanner,
  products,
  categories,
  webhookLogs,
  onRefresh,
  onNotice,
}: AdminHomeProductsProps) {
  // Home Banner form state
  const [packFiles,setPackFiles]=useState<File[]>([]);
  const [progress,setProgress]=useState('');
  const [opened,setOpened]=useState('');
  const [kiwiSecret,setKiwiSecret]=useState('');
  const [kiwiProduct,setKiwiProduct]=useState('');
  const [kiwiActive,setKiwiActive]=useState(true);
  const [bannerTitle, setBannerTitle] = useState(homeBanner.title);
  const [bannerSubtitle, setBannerSubtitle] = useState(homeBanner.subtitle);
  const [bannerCta, setBannerCta] = useState(homeBanner.ctaLabel);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [savingBanner, setSavingBanner] = useState(false);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  // Create Product form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priceLabel, setPriceLabel] = useState('');
  const [salesUrl, setSalesUrl] = useState('');
  const [accessType, setAccessType] = useState<'link' | 'category'>('link');
  const [promo,setPromo]=useState<Promo>(emptyPromo);
  const [editingPromo,setEditingPromo]=useState<Promo>(emptyPromo);
  const [accessUrl, setAccessUrl] = useState('');
  const [linkedCategoryId, setLinkedCategoryId] = useState(categories[0]?.id || '');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [creatingProduct, setCreatingProduct] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  // Per-product UI state
  const [testEmailByProduct, setTestEmailByProduct] = useState<Record<string, string>>({});
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Edit product state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editSalesUrl, setEditSalesUrl] = useState('');
  const [editAccessType, setEditAccessType] = useState<'link' | 'category'>('link');
  const [editAccessUrl, setEditAccessUrl] = useState('');
  const [editLinkedCatId, setEditLinkedCatId] = useState('');
  const [editCoverFile, setEditCoverFile] = useState<File | null>(null);

  useEffect(() => {
    setBannerTitle(homeBanner.title);
    setBannerSubtitle(homeBanner.subtitle);
    setBannerCta(homeBanner.ctaLabel);
  }, [homeBanner]);

  useEffect(() => {
    if (!linkedCategoryId && categories.length > 0) {
      setLinkedCategoryId(categories[0].id);
    }
  }, [categories, linkedCategoryId]);

  useEffect(() => {
    return () => {
      if (bannerPreview) URL.revokeObjectURL(bannerPreview);
    };
  }, [bannerPreview]);

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  async function handleSelectBannerImage(file: File | null) {
    if (!file) return;
    if (bannerPreview) URL.revokeObjectURL(bannerPreview);
    const localPreview = URL.createObjectURL(file);
    setBannerFile(file);
    setBannerPreview(localPreview);
    setSavingBanner(true);
    try {
      await api.updateHomeBanner(adminToken, {
        title: bannerTitle.trim(),
        subtitle: bannerSubtitle.trim(),
        ctaLabel: bannerCta.trim(),
        image: file,
      });
      setBannerFile(null);
      URL.revokeObjectURL(localPreview);
      setBannerPreview(null);
      if (bannerInputRef.current) bannerInputRef.current.value = '';
      await onRefresh();
      onNotice('ok', 'Capa de Figurinhas atualizada e já publicada na Home!');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao enviar capa de Figurinhas.');
    } finally {
      setSavingBanner(false);
    }
  }

  async function handleSaveBanner(e: FormEvent) {
    e.preventDefault();
    setSavingBanner(true);
    try {
      await api.updateHomeBanner(adminToken, {
        title: bannerTitle.trim(),
        subtitle: bannerSubtitle.trim(),
        ctaLabel: bannerCta.trim(),
        image: bannerFile,
      });
      setBannerFile(null);
      if (bannerPreview) {
        URL.revokeObjectURL(bannerPreview);
        setBannerPreview(null);
      }
      if (bannerInputRef.current) bannerInputRef.current.value = '';
      await onRefresh();
      onNotice('ok', 'Capa de Figurinhas da Home atualizada.');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao atualizar capa.');
    } finally {
      setSavingBanner(false);
    }
  }

  async function handleRemoveBannerImage() {
    setSavingBanner(true);
    try {
      await api.updateHomeBanner(adminToken, { removeImage: true });
      setBannerFile(null);
      if (bannerPreview) {
        URL.revokeObjectURL(bannerPreview);
        setBannerPreview(null);
      }
      if (bannerInputRef.current) bannerInputRef.current.value = '';
      await onRefresh();
      onNotice('ok', 'Imagem removida. O cartão padrão de Figurinhas foi restaurado.');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao remover imagem.');
    } finally {
      setSavingBanner(false);
    }
  }

  async function handleCreateProduct(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !salesUrl.trim()) {
      onNotice('error', 'Preencha o nome do produto e o link da página de vendas.');
      return;
    }

    setCreatingProduct(true);
    try {
      const created=await api.createProduct(adminToken, {
        title: title.trim(),
        description: description.trim(),
        priceLabel: priceLabel.trim(),
        salesUrl: salesUrl.trim(),
        accessUrl:accessUrl.trim(),
        ...await preparePromo(promo,adminToken),
        accessType,
        kiwiId:kiwiProduct.trim(),
        linkedCategoryId: accessType === 'category' ? linkedCategoryId : null,
        cover: coverFile,
      });
      let configured=true;
      if(kiwiSecret.trim()){
        try {
          const response=await fetch('/api/admin/kiwify/products/'+created.id,{
            method:'PUT',headers:{Authorization:'Bearer '+adminToken,'Content-Type':'application/json'},
            body:JSON.stringify({token:kiwiSecret.trim(),product:kiwiProduct.trim(),active:kiwiActive})
          });
          configured=response.ok;
        }catch{configured=false}
      }
      const failure=await uploadPngs(created.id,adminToken,packFiles,setProgress);
      setPackFiles([]);setOpened(created.id);
      setKiwiSecret('');setKiwiProduct('');setKiwiActive(true);
      setTitle('');
      setDescription('');
      setPriceLabel('');
      setSalesUrl('');
      setAccessUrl('');setPromo(emptyPromo);
      setCoverFile(null);
      if (coverPreview) {
        URL.revokeObjectURL(coverPreview);
        setCoverPreview(null);
      }
      if (coverInputRef.current) coverInputRef.current.value = '';
      await onRefresh();
      if(failure)return onNotice('error','Produto criado. '+failure);
      if(!configured)return onNotice('error','Produto criado. Confira o token e use um ID exclusivo da Kiwify no cartão do produto.');
      onNotice('ok', 'Produto visível na Home. Confira a Kiwify e os arquivos antes de divulgar.');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao cadastrar produto.');
    } finally {
      setProgress('');setCreatingProduct(false);
    }
  }

  function startEditProduct(p: StoreProduct) {
    setEditingId(p.id);
    setEditTitle(p.title);
    setEditDesc(p.description);
    setEditPrice(p.priceLabel);
    setEditSalesUrl(p.salesUrl);
    setEditAccessType(p.accessType);
    setEditAccessUrl(p.accessUrl||'');
    setEditingPromo({cta:p.postCta||'Acessar Pack',existing:p.videoFile||''});
    setEditLinkedCatId(p.linkedCategoryId || categories[0]?.id || '');
    setEditCoverFile(null);
  }

  async function handleSaveEdit(productId: string) {
    setBusyProductId(productId);
    try {
      await api.updateProduct(adminToken, productId, {
        title: editTitle.trim(),
        description: editDesc.trim(),
        priceLabel: editPrice.trim(),
        salesUrl: editSalesUrl.trim(),
        accessType: editAccessType,
        accessUrl: editAccessUrl.trim(),
        ...await preparePromo(editingPromo,adminToken),
        linkedCategoryId: editAccessType === 'category' ? editLinkedCatId : null,
        cover: editCoverFile,
      });
      setEditingId(null);
      setEditCoverFile(null);
      await onRefresh();
      onNotice('ok', 'Produto atualizado.');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao atualizar produto.');
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleToggleActive(product: StoreProduct) {
    setBusyProductId(product.id);
    try {
      await api.updateProduct(adminToken, product.id, { active: !product.active });
      await onRefresh();
      onNotice('ok', product.active ? 'Produto ocultado da Home.' : 'Produto visível na Home.');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao alterar visibilidade.');
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleDeleteProduct(productId: string) {
    setBusyProductId(productId);
    try {
      await api.deleteProduct(adminToken, productId);
      setConfirmDeleteId(null);
      await onRefresh();
      onNotice('ok', 'Produto removido.');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao remover produto.');
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleRevokeEmail(productId: string, email: string) {
    setBusyProductId(productId);
    try {
      await api.toggleProductEmailAccess(adminToken, productId, email, 'revoke');
      await onRefresh();
      onNotice('ok', `Acesso de ${email} revogado.`);
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao revogar acesso.');
    } finally {
      setBusyProductId(null);
    }
  }

  const displayedBannerPreview = bannerPreview || homeBanner.imageUrl;

  return (
    <div className="space-y-8">
      {/* 1. Fixed Home Cover/Banner for Figurinhas */}
      <section className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display font-bold text-lg text-[#4A0D2E]">
            Capa / Banner de Figurinhas (fixo na Home)
          </h2>
          <p className="mt-0.5 text-sm text-[#6E5A65]">
            Escolha a imagem de capa para o bloco de Figurinhas na tela Home. Ao selecionar o arquivo, a nova capa já é aplicada automaticamente.
          </p>
        </div>

        {/* Clickable Preview */}
        <label
          htmlFor="home-banner-upload"
          className="group relative block rounded-2xl overflow-hidden border border-[#4A0D2E]/12 bg-[#2C081C] cursor-pointer"
        >
          {displayedBannerPreview ? (
            <img
              src={displayedBannerPreview}
              alt="Prévia da capa de Figurinhas"
              className="w-full h-auto max-h-[340px] object-cover block"
            />
          ) : (
            <div className="p-6 bg-gradient-to-br from-[#4A0D2E] via-[#3A0924] to-[#240616] text-white">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#FF8A7A]">
                Capa padrão atual (clique para escolher uma imagem)
              </p>
              <p className="mt-1.5 font-display font-extrabold text-xl">{bannerTitle || 'Figurinhas para Stories'}</p>
              <p className="mt-1 text-sm text-white/75">{bannerSubtitle}</p>
            </div>
          )}
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
            <span className="opacity-0 group-hover:opacity-100 transition-opacity px-4 py-2 rounded-xl bg-white text-[#4A0D2E] text-xs font-bold shadow-md inline-flex items-center gap-1.5">
              <ImagePlus className="w-4 h-4 text-[#F9412E]" />
              <span>{savingBanner ? 'Enviando...' : 'Escolher imagem de capa'}</span>
            </span>
          </div>
        </label>

        <form onSubmit={handleSaveBanner} className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => handleSelectBannerImage(e.target.files?.[0] || null)}
              className="hidden"
              id="home-banner-upload"
            />
            <label
              htmlFor="home-banner-upload"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F9412E] hover:bg-[#E13220] text-sm font-semibold text-white cursor-pointer transition-colors"
            >
              <ImagePlus className="w-4 h-4" />
              <span>
                {savingBanner
                  ? 'Enviando capa...'
                  : homeBanner.imageUrl
                    ? 'Trocar capa de Figurinhas'
                    : 'Escolher capa de Figurinhas'}
              </span>
            </label>

            {homeBanner.imageUrl && (
              <button
                type="button"
                onClick={handleRemoveBannerImage}
                disabled={savingBanner}
                className="px-3.5 py-2.5 rounded-xl border border-[#C82315]/25 text-xs font-semibold text-[#C82315] hover:bg-[#FFF3F1] cursor-pointer"
              >
                Remover capa
              </button>
            )}
            <span className="text-xs text-[#7A6671]">
              PNG, JPG ou WebP · Conversão automática para WebP a 80%, até 1000 px de altura, mantendo a proporção.
            </span>
          </div>

          <CoverDetails url={homeBanner.imageUrl} info={homeBanner.coverInfo}/>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[#4A0D2E]/8">
            <div>
              <label htmlFor="banner-title" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                Título (se não usar imagem)
              </label>
              <input
                id="banner-title"
                type="text"
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
                maxLength={80}
                className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
              />
            </div>
            <div>
              <label htmlFor="banner-cta" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                Texto do botão (se não usar imagem)
              </label>
              <input
                id="banner-cta"
                type="text"
                value={bannerCta}
                onChange={(e) => setBannerCta(e.target.value)}
                maxLength={40}
                className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
              />
            </div>
            <div>
              <label htmlFor="banner-sub" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                Subtítulo (se não usar imagem)
              </label>
              <input
                id="banner-sub"
                type="text"
                value={bannerSubtitle}
                onChange={(e) => setBannerSubtitle(e.target.value)}
                maxLength={180}
                className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingBanner}
            className="px-4 py-2 rounded-xl border border-[#4A0D2E]/18 hover:bg-[#FAF6F2] disabled:opacity-60 text-[#4A0D2E] text-xs font-semibold cursor-pointer transition-colors"
          >
            {savingBanner ? 'Salvando...' : 'Salvar textos'}
          </button>
        </form>
      </section>

      <CaktoPanel kiwi token={adminToken} logs={webhookLogs} />

      {/* 2. Create New Product */}
      <section className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display font-bold text-lg text-[#4A0D2E]">
            Cadastrar novo produto na Home
          </h2>
          <p className="mt-0.5 text-sm text-[#6E5A65]">
            Use o mesmo ID da Kiwify no checkout e na oferta adicional. O preço exibido aqui é informativo. O valor cobrado é definido na Kiwify.
          </p>
        </div>

        <form onSubmit={handleCreateProduct} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Cover upload preview */}
            <div>
              <span className="block text-xs font-semibold text-[#4A0D2E] mb-1.5">
                Capa do produto
              </span>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (coverPreview) URL.revokeObjectURL(coverPreview);
                  setCoverFile(f);
                  setCoverPreview(f ? URL.createObjectURL(f) : null);
                }}
                className="hidden"
                id="new-product-cover"
              />
              <label
                htmlFor="new-product-cover"
                className="block w-full max-w-[300px] aspect-[5/6] rounded-2xl border-2 border-dashed border-[#4A0D2E]/20 hover:border-[#F9412E] bg-[#FCFBF9] overflow-hidden cursor-pointer transition-colors"
              >
                {coverPreview ? (
                  <img src={coverPreview} alt="Prévia da capa" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                    <ImagePlus className="w-6 h-6 text-[#F9412E]" />
                    <span className="mt-2 text-xs font-semibold text-[#4A0D2E]">
                      Escolher imagem de capa
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#7A6671]">PNG, JPG ou WebP · Arte sugerida 1000 × 1200 px · Conversão para WebP a 80%, até 1000 px de altura</span>
                  </div>
                )}
              </label>
            </div>

            {/* Form fields */}
            <div className="lg:col-span-2 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="prod-title" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                    Nome do produto *
                  </label>
                  <input
                    id="prod-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex.: Pack Stories Profissionais"
                    maxLength={80}
                    className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
                  />
                </div>
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                    Preço (opcional)
                  </label>
                  <input
                    id="prod-price"
                    type="text"
                    value={priceLabel}
                    onChange={(e) => setPriceLabel(e.target.value)}
                    placeholder="R$ 47,00"
                    maxLength={30}
                    className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
                  />
                </div>
              </div>

              <ShortDescription value={description} onChange={setDescription} />

              <div>
                <label htmlFor="prod-sales-url" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                  Link de compra na Kiwify *
                </label>
                <input
                  id="prod-sales-url"
                  type="url"
                  required
                  value={salesUrl}
                  onChange={(e) => setSalesUrl(e.target.value)}
                  placeholder="https://pay.kiwify.com.br/..."
                  className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
                />
              </div>

              <PromoFields value={promo} change={setPromo} link={accessUrl} setLink={setAccessUrl}/>
              <label className="block text-sm font-semibold">Arquivos do pack (opcional)
                <input key={creatingProduct?'upload':'idle'} type="file" multiple accept="image/png" disabled={creatingProduct}
                  onChange={e=>setPackFiles(Array.from(e.target.files??[]))} className="block mt-2 w-full border rounded-xl p-3 file:bg-[#F9412E] file:text-white file:px-4 file:py-2 file:rounded-xl file:mr-2 file:cursor-pointer"/>
                <span className="text-xs font-normal">Selecione vários PNGs de até 4 MB cada ou adicione depois. {packFiles.length} selecionado(s).</span>
              </label>
            </div>
          </div>
          <fieldset className="space-y-3 rounded-xl border border-[#4A0D2E]/10 p-4 text-sm text-[#4A0D2E]">
            <legend className="font-bold px-2">Webhook da Kiwify</legend>
            <p>Informe o ID do produto. Depois de salvar, copie a URL exclusiva e configure o token no cartão do pack.</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="grid gap-2">Token da Kiwify<input type="password" autoComplete="new-password" className="border rounded-xl p-3 min-w-0" value={kiwiSecret} placeholder="Opcional no cadastro" maxLength={1024} onChange={e=>setKiwiSecret(e.target.value)}/></label>
              <label className="grid gap-2">ID do produto<input className="border rounded-xl p-3 min-w-0" value={kiwiProduct} required maxLength={200} onChange={e=>setKiwiProduct(e.target.value)}/></label>
            </div>
            <label className="flex gap-2"><input type="checkbox" checked={kiwiActive} onChange={e=>setKiwiActive(e.target.checked)}/> Receber eventos da Kiwify após configurar</label>
          </fieldset>
          <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#7A6671] inline-flex items-center gap-1.5">
              <Webhook className="w-3.5 h-3.5 text-[#F9412E]" />
              <span>Após salvar, confira a entrega, configure o webhook exclusivo e clique em Exibir na Home.</span>
            </p>
            <button
              type="submit"
              disabled={creatingProduct}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F9412E] hover:bg-[#E13220] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{creatingProduct ? (progress||'Cadastrando...') : 'Cadastrar produto e gerar webhook'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* 3. Registered Products & Webhook Controls */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-lg text-[#4A0D2E]">
              Produtos cadastrados ({products.length})
            </h2>
            <p className="text-xs sm:text-sm text-[#6E5A65]">
              Na Kiwify, crie um webhook para cada pack e selecione compra aprovada, reembolso e chargeback. Use o mesmo produto no checkout e no order bump.
            </p>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-10 text-center">
            <p className="font-display font-bold text-base text-[#4A0D2E]">
              Nenhum produto extra cadastrado ainda
            </p>
            <p className="mt-1 text-sm text-[#6E5A65]">
              Por enquanto, a aba Home exibirá apenas o banner fixo de Figurinhas. Cadastre seu primeiro produto acima quando quiser vender na Home.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {products.map((product) => {
              const isEditing = editingId === product.id;
              const isBusy = busyProductId === product.id;

              return (
                <div
                  key={product.id}
                  className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-5 space-y-5"
                >
                  {isEditing ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display font-bold text-base text-[#4A0D2E]">
                          Editando: {product.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1.5 rounded-lg text-[#7A6671] hover:text-[#4A0D2E] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Nome"
                          className="sm:col-span-2 h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm"
                        />
                        <input
                          type="text"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          placeholder="Preço"
                          className="h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm"
                        />
                      </div>

                      <ShortDescription value={editDesc} onChange={setEditDesc} />

                      <input
                        type="url"
                        value={editSalesUrl}
                        onChange={(e) => setEditSalesUrl(e.target.value)}
                        placeholder="Link da página de vendas (https://...)"
                        className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm"
                      />

                      <PackFiles key={product.id} product={product.id} title={product.title} token={adminToken} />
                      <CoverDetails url={product.coverUrl} info={product.coverInfo}/>
                      <CoverDetails file={editCoverFile}/>
                      <p className="text-sm font-semibold">Trocar capa do produto · Arte sugerida 1000 × 1200 px · Conversão para WebP a 80%, até 1000 px de altura</p>
                      <PromoFields value={editingPromo} change={setEditingPromo} link={editAccessUrl} setLink={setEditAccessUrl}/>
                      <div className="flex flex-wrap items-center gap-3">
                        <input
                          type="file"
                          aria-label="Trocar capa do produto"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => setEditCoverFile(e.target.files?.[0] || null)}
                          className="text-xs text-[#6E5A65] file:rounded-xl file:border file:px-3 file:py-2 file:mr-2 file:cursor-pointer"
                        />
                        <div className="ml-auto flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-4 py-2 rounded-xl border border-[#4A0D2E]/15 text-xs font-semibold text-[#4A0D2E] cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveEdit(product.id)}
                            className="px-4 py-2 rounded-xl bg-[#F9412E] hover:bg-[#E13220] text-white text-xs font-semibold cursor-pointer"
                          >
                            Salvar alterações
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Product Summary Header */}
                      <div className="flex flex-col sm:flex-row gap-4">
                        <div className="w-full sm:w-44 aspect-[5/6] rounded-xl overflow-hidden bg-[#1E121A] shrink-0 border border-[#4A0D2E]/10">
                          {product.coverUrl ? (
                            <img
                              src={product.coverUrl}
                              alt={product.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-white/50 px-3 text-center">
                              Sem capa
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          {product.coverInfo && <CoverDetails url={product.coverUrl} info={product.coverInfo}/>}
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-display font-bold text-lg text-[#4A0D2E]">
                                  {product.title}
                                </h3>
                                {product.priceLabel && (
                                  <span className="text-xs font-bold text-[#F9412E]">
                                    {product.priceLabel}
                                  </span>
                                )}
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                                    product.active
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-[#F2EDE7] text-[#6E5A65]'
                                  }`}
                                >
                                  {product.active ? 'Visível na Home' : 'Oculto'}
                                </span>
                              </div>
                              {product.description && (
                                <p className="text-sm text-[#6E5A65] mt-0.5">{product.description}</p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditProduct(product)}
                                title="Editar produto"
                                className="p-2 rounded-lg border border-[#4A0D2E]/12 text-[#4A0D2E] hover:bg-[#FAF6F2] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleActive(product)}
                                title={product.active ? 'Ocultar da Home' : 'Exibir na Home'}
                                className="p-2 rounded-lg border border-[#4A0D2E]/12 text-[#4A0D2E] hover:bg-[#FAF6F2] cursor-pointer"
                              >
                                {product.active ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {confirmDeleteId === product.id ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteProduct(product.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#C82315] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(product.id)}
                                  title="Excluir produto"
                                  className="p-2 rounded-lg border border-[#4A0D2E]/12 text-[#7A6671] hover:text-[#C82315] hover:border-[#C82315]/30 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#6E5A65]">
                            <span className="inline-flex items-center gap-1 truncate max-w-full">
                              <Link2 className="w-3.5 h-3.5 text-[#8E7784] shrink-0" />
                              <strong className="text-[#4A0D2E]">Venda:</strong>{' '}
                              <span className="truncate">{product.salesUrl}</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Unlock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <strong className="text-[#4A0D2E]">Libera:</strong>{' '}
                              {product.accessType === 'category'
                                ? categories.find((c) => c.id === product.linkedCategoryId)?.name ||
                                  'Categoria'
                                : product.accessUrl || 'PNGs individuais'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <PackButton product={product.id} title={product.title} token={adminToken} styleClass="border rounded-xl px-4 py-3 font-semibold text-sm">Arquivos do pack</PackButton>
                      <details className="group" open={opened===product.id} onToggle={e=>{if(e.currentTarget.open)setOpened(product.id);else setOpened(id=>id===product.id?'':id)}}><summary className="cursor-pointer text-sm font-semibold text-[#4A0D2E] py-2">Configurar Kiwify e ver logs</summary>{opened===product.id&&<CaktoPanel kiwi item={product} token={adminToken} logs={webhookLogs}/>}</details>
                      <div>
                        {/* Unlocked Emails List */}
                        {product.unlockedEmails.length > 0 && (
                          <div className="pt-3 border-t border-[#4A0D2E]/8 space-y-2">
                            <p className="text-[11px] font-semibold text-[#4A0D2E]">
                              E-mails liberados ({product.unlockedEmails.length}):
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {product.unlockedEmails.map((email) => (
                                <span
                                  key={email}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#4A0D2E]/12 text-xs text-[#2C081C]"
                                >
                                  <span>{email}</span>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleRevokeEmail(product.id, email)}
                                    aria-label={`Revogar acesso de ${email}`}
                                    className="text-[#8E7784] hover:text-[#C82315] cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

    </div>
  );
}

function ShortDescription({value,onChange}:{value:string;onChange:(v:string)=>void}){
  const measure=useRef<HTMLSpanElement>(null);
  const [limit,setLimit]=useState('');
  function fits(text:string){
    const box=measure.current!;
    if(text.length>180||text.split('\n').length>2)return false;
    box.textContent=text+'\u200b';
    return box.scrollHeight<=40;
  }
  function paste(input:HTMLTextAreaElement,raw:string){
    const text=raw.replace(/\r\n?/g,'\n');
    if(!text)return;
    const before=value.slice(0,input.selectionStart);
    const after=value.slice(input.selectionEnd);
    const room=Math.max(0,180-before.length-after.length);
    const sample=text.slice(0,room+1);
    const parts=typeof Intl.Segmenter==='function'
      ? Array.from(new Intl.Segmenter('pt-BR',{granularity:'grapheme'}).segment(sample),part=>part.segment)
      : Array.from(sample);
    let low=0,high=parts.length;
    while(low<high){
      const mid=Math.ceil((low+high)/2);
      if(fits(before+parts.slice(0,mid).join('')+after))low=mid;
      else high=mid-1;
    }
    const accepted=parts.slice(0,low).join('');
    setLimit(accepted.length===text.length?'':accepted
      ? 'Colei o trecho que cabe em duas linhas. O restante foi descartado.'
      : 'Sem espaço para colar. Selecione ou apague parte da descrição.');
    if(!accepted)return;
    onChange(before+accepted+after);
    const cursor=before.length+accepted.length;
    requestAnimationFrame(()=>{if(document.activeElement===input)input.setSelectionRange(cursor,cursor)});
  }
  return <div className="space-y-2">
    <label className="block text-xs font-semibold text-[#4A0D2E]">
      Descrição curta · até 2 linhas no cartão
      <textarea rows={2} value={value} maxLength={180}
        placeholder="Resumo do que a cliente recebe ao comprar"
        className="block w-full mt-1 p-3 rounded-xl border border-[#4A0D2E]/18 text-sm font-normal resize-none focus:outline-none focus:border-[#F9412E]"
        onPaste={e=>{
          e.preventDefault();
          paste(e.currentTarget,e.clipboardData.getData('text/plain'));
        }}
        onChange={e=>{
          const next=e.currentTarget.value;
          const exceeds=!fits(next);
          setLimit(exceeds?'O texto precisa caber em duas linhas. Encurte a descrição.':'');
          if(!exceeds||next.length<value.length)onChange(next);
        }}/>
    </label>
    <span ref={measure} aria-hidden="true" className="fixed invisible pointer-events-none top-0 left-0 block whitespace-pre-wrap [overflow-wrap:anywhere]" style={{width:'18em',fontSize:14,lineHeight:'20px'}} />
    <div className="rounded-xl bg-[#35061F] text-white p-3 text-center text-sm">
      <span className="mx-auto block max-w-[18em] whitespace-pre-wrap [overflow-wrap:anywhere] line-clamp-2">{value||'Prévia da descrição'}</span>
    </div>
    {limit&&<p role="status" className="text-xs text-[#9c261c]">{limit}</p>}
  </div>
}

function CoverDetails({url,info,file}:{url?:string|null;info?:string;file?:File|null}){
  const [details,setDetails]=useState('');
  useEffect(()=>{
    setDetails('');
    if(!file&&(info||!url))return;
    const controller=new AbortController();
    async function inspect(){
      const blob=file||await fetch(url!,{signal:controller.signal}).then(r=>{
        if(!r.ok)throw Error();
        return r.blob();
      });
      if(!blob)throw Error();
      const src=URL.createObjectURL(blob);
      try{
        const image=new Image();
        image.src=src;
        await image.decode();
        if(!controller.signal.aborted)setDetails(image.naturalWidth+' × '+image.naturalHeight+' px · '+blob.type.replace('image/','').toUpperCase()+' · '+(blob.size/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' KB');
      }finally{URL.revokeObjectURL(src)}
    }
    void inspect().catch(()=>{if(!controller.signal.aborted)setDetails('Não foi possível ler a imagem.')});
    return ()=>controller.abort();
  },[url,info,file]);
  if(!url&&!file)return null;
  return <p aria-live="polite" className="text-xs text-[#4A0D2E] rounded-lg bg-[#FCF6F8] px-3 py-2">
    <strong>{file?'Arquivo selecionado':'Capa salva'}</strong> · {(!file&&info)||details||'Verificando…'}
  </p>
}

type Promo={cta:string;existing:string;file?:File}
const emptyPromo:Promo={cta:'Acessar Pack',existing:''}

async function preparePromo(value:Promo,token:string){
  const postCta=value.cta.trim()||'Acessar Pack'
  const file=value.file
  if(!file)return {postCta,videoFile:value.existing}
  if(file.type!=='video/mp4'||!file.size||file.size>50000000)throw Error('Selecione um vídeo MP4 de até 50 MB.')
  const r=await fetch('/api/admin/promo-upload',{method:'POST',headers:{Authorization:'Bearer '+token}})
  if(!r.ok)throw Error('Não foi possível iniciar o envio do vídeo.')
  const upload=await r.json()
  const sent=await fetch(upload.url,{method:'PUT',headers:{apikey:upload.apikey,'Content-Type':'video/mp4','x-upsert':'false'},body:file})
  if(!sent.ok)throw Error('Falha no envio do vídeo. Tente novamente.')
  return {postCta,videoFile:upload.file as string}
}

function PromoFields({value,change,link,setLink}:{value:Promo;change:(next:Promo)=>void;link:string;setLink:(url:string)=>void}){
  return <div className="grid gap-3 text-sm col-span-full min-w-0">
    <label className="grid gap-1 font-semibold">Vídeo de venda (opcional)
      <span className="text-xs font-normal">Stories 9:16 · MP4 até 50 MB · Vídeo público. Sem vídeo, o botão abre a página de compra.</span>
      <input type="file" accept="video/mp4" className="sr-only" onChange={e=>{
        const file=e.target.files?.[0]
        if(file)change({...value,file})
        e.target.value=''
      }}/>
      <span className="border rounded-xl p-3 cursor-pointer text-center break-all focus-within:ring">{value.file?.name||(value.existing?'Vídeo cadastrado · Trocar vídeo':'Escolher vídeo')}</span>
    </label>
    {(value.existing||value.file)&&<button type="button" className="text-red-700 justify-self-start" onClick={()=>change({...value,file:undefined,existing:''})}>Remover vídeo</button>}
    <label className="grid gap-1">CTA após a compra
      <input className="border rounded-xl p-3 min-w-0" maxLength={32} value={value.cta} placeholder="Acessar Pack" onChange={e=>change({...value,cta:e.target.value})}/>
    </label>
    <label className="grid gap-1">Direcionamento após a compra
      <input className="border rounded-xl p-3 min-w-0" type="url" value={link} placeholder="https://www.canva.com/..." onChange={e=>setLink(e.target.value)}/>
      <span className="text-xs">Com o link, o botão abre o conteúdo diretamente. Deixe em branco para entregar os PNGs.</span>
    </label>
  </div>
}
