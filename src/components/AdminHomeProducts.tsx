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
  const [accessUrl, setAccessUrl] = useState('');
  const [linkedCategoryId, setLinkedCategoryId] = useState(categories[0]?.id || '');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [creatingProduct, setCreatingProduct] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  // Per-product UI state
  const [copiedWebhookId, setCopiedWebhookId] = useState<string | null>(null);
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

  function getWebhookUrl(product: StoreProduct): string {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/api/webhooks/products/${product.id}?token=${product.webhookSecret}`;
  }

  async function handleCopyWebhook(product: StoreProduct) {
    const url = getWebhookUrl(product);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedWebhookId(product.id);
      onNotice('ok', 'URL do webhook copiada! Cole na configuração da sua plataforma de vendas.');
      window.setTimeout(() => {
        setCopiedWebhookId((prev) => (prev === product.id ? null : prev));
      }, 2000);
    } catch {
      onNotice('error', 'Não foi possível copiar automaticamente. Selecione a URL manualmente.');
    }
  }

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
      await api.createProduct(adminToken, {
        title: title.trim(),
        description: description.trim(),
        priceLabel: priceLabel.trim(),
        salesUrl: salesUrl.trim(),
        accessType,
        accessUrl: accessType === 'link' ? accessUrl.trim() : undefined,
        linkedCategoryId: accessType === 'category' ? linkedCategoryId : null,
        cover: coverFile,
      });
      setTitle('');
      setDescription('');
      setPriceLabel('');
      setSalesUrl('');
      setAccessUrl('');
      setCoverFile(null);
      if (coverPreview) {
        URL.revokeObjectURL(coverPreview);
        setCoverPreview(null);
      }
      if (coverInputRef.current) coverInputRef.current.value = '';
      await onRefresh();
      onNotice('ok', 'Produto cadastrado! A URL do webhook foi gerada logo abaixo.');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao cadastrar produto.');
    } finally {
      setCreatingProduct(false);
    }
  }

  function startEditProduct(p: StoreProduct) {
    setEditingId(p.id);
    setEditTitle(p.title);
    setEditDesc(p.description);
    setEditPrice(p.priceLabel);
    setEditSalesUrl(p.salesUrl);
    setEditAccessType(p.accessType);
    setEditAccessUrl(p.accessUrl);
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
        accessUrl: editAccessType === 'link' ? editAccessUrl.trim() : '',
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

  async function handleRegenerateSecret(productId: string) {
    setBusyProductId(productId);
    try {
      await api.regenerateProductWebhookSecret(adminToken, productId);
      await onRefresh();
      onNotice('ok', 'Novo token gerado. Atualize a URL do webhook na sua plataforma de vendas.');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao gerar novo token.');
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleSimulateWebhook(productId: string, action: 'grant' | 'revoke') {
    const email = (testEmailByProduct[productId] || '').trim();
    if (!email) {
      onNotice('error', 'Digite um e-mail para simular o webhook.');
      return;
    }
    setBusyProductId(productId);
    try {
      await api.testProductWebhook(adminToken, productId, email, action);
      setTestEmailByProduct((prev) => ({ ...prev, [productId]: '' }));
      await onRefresh();
      onNotice(
        'ok',
        action === 'grant'
          ? `Compra simulada! ${email} agora tem acesso liberado na Home.`
          : `Reembolso simulado! Acesso revogado para ${email}.`,
      );
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Erro ao simular webhook.');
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
              PNG, JPG ou WebP · A imagem aparece inteira sem cortes na Home
            </span>
          </div>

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

      {/* 2. Create New Product */}
      <section className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display font-bold text-lg text-[#4A0D2E]">
            Cadastrar novo produto na Home
          </h2>
          <p className="mt-0.5 text-sm text-[#6E5A65]">
            Suba uma capa e informe o link da página de vendas. Ao salvar, a URL de webhook exclusiva deste produto é gerada automaticamente para liberar o acesso após a compra.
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
                className="block aspect-[16/10] rounded-2xl border-2 border-dashed border-[#4A0D2E]/20 hover:border-[#F9412E] bg-[#FCFBF9] overflow-hidden cursor-pointer transition-colors"
              >
                {coverPreview ? (
                  <img src={coverPreview} alt="Prévia da capa" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
                    <ImagePlus className="w-6 h-6 text-[#F9412E]" />
                    <span className="mt-2 text-xs font-semibold text-[#4A0D2E]">
                      Escolher imagem de capa
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#7A6671]">PNG, JPG ou WebP (16:10)</span>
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

              <div>
                <label htmlFor="prod-desc" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                  Descrição curta
                </label>
                <input
                  id="prod-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Resumo do que a cliente recebe ao comprar"
                  maxLength={180}
                  className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
                />
              </div>

              <div>
                <label htmlFor="prod-sales-url" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                  Link da página de vendas / checkout *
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prod-access-type" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                    O que libera após a compra?
                  </label>
                  <select
                    id="prod-access-type"
                    value={accessType}
                    onChange={(e) => setAccessType(e.target.value as 'link' | 'category')}
                    className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 bg-white text-sm focus:outline-none focus:border-[#F9412E]"
                  >
                    <option value="link">Abrir um link de acesso (Drive, Notion, site)</option>
                    <option value="category">Abrir uma categoria de figurinhas</option>
                  </select>
                </div>

                {accessType === 'link' ? (
                  <div>
                    <label htmlFor="prod-access-url" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                      Link do conteúdo liberado
                    </label>
                    <input
                      id="prod-access-url"
                      type="url"
                      value={accessUrl}
                      onChange={(e) => setAccessUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm focus:outline-none focus:border-[#F9412E]"
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="prod-linked-cat" className="block text-xs font-semibold text-[#4A0D2E] mb-1">
                      Categoria vinculada
                    </label>
                    <select
                      id="prod-linked-cat"
                      value={linkedCategoryId}
                      onChange={(e) => setLinkedCategoryId(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 bg-white text-sm focus:outline-none focus:border-[#F9412E]"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#7A6671] inline-flex items-center gap-1.5">
              <Webhook className="w-3.5 h-3.5 text-[#F9412E]" />
              <span>A URL do webhook será criada automaticamente ao salvar o produto.</span>
            </p>
            <button
              type="submit"
              disabled={creatingProduct}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F9412E] hover:bg-[#E13220] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{creatingProduct ? 'Cadastrando...' : 'Cadastrar produto e gerar webhook'}</span>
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
              Copie a URL do webhook de cada produto e cole na sua plataforma de pagamento (evento: compra aprovada / reembolso).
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
              const webhookUrl = getWebhookUrl(product);
              const isCopied = copiedWebhookId === product.id;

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

                      <input
                        type="text"
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        placeholder="Descrição curta"
                        className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm"
                      />

                      <input
                        type="url"
                        value={editSalesUrl}
                        onChange={(e) => setEditSalesUrl(e.target.value)}
                        placeholder="Link da página de vendas (https://...)"
                        className="w-full h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm"
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <select
                          value={editAccessType}
                          onChange={(e) => setEditAccessType(e.target.value as 'link' | 'category')}
                          className="h-10 px-3 rounded-xl border border-[#4A0D2E]/18 bg-white text-sm"
                        >
                          <option value="link">Link externo liberado</option>
                          <option value="category">Categoria de figurinhas</option>
                        </select>
                        {editAccessType === 'link' ? (
                          <input
                            type="url"
                            value={editAccessUrl}
                            onChange={(e) => setEditAccessUrl(e.target.value)}
                            placeholder="Link do conteúdo liberado"
                            className="h-10 px-3 rounded-xl border border-[#4A0D2E]/18 text-sm"
                          />
                        ) : (
                          <select
                            value={editLinkedCatId}
                            onChange={(e) => setEditLinkedCatId(e.target.value)}
                            className="h-10 px-3 rounded-xl border border-[#4A0D2E]/18 bg-white text-sm"
                          >
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => setEditCoverFile(e.target.files?.[0] || null)}
                          className="text-xs text-[#6E5A65]"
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
                        <div className="w-full sm:w-44 aspect-[16/10] rounded-xl overflow-hidden bg-[#1E121A] shrink-0 border border-[#4A0D2E]/10">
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
                                : product.accessUrl || 'Acesso interno'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Webhook URL & Simulation Box */}
                      <div className="rounded-xl bg-[#FCFBF9] border border-[#4A0D2E]/10 p-4 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4A0D2E]">
                            <Webhook className="w-4 h-4 text-[#F9412E]" />
                            <span>URL do Webhook (POST)</span>
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRegenerateSecret(product.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6E5A65] hover:text-[#4A0D2E] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Gerar novo token</span>
                          </button>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            readOnly
                            value={webhookUrl}
                            onFocus={(e) => e.currentTarget.select()}
                            className="flex-1 h-10 px-3 rounded-lg bg-white border border-[#4A0D2E]/15 font-mono text-xs text-[#2C081C]"
                          />
                          <button
                            type="button"
                            onClick={() => handleCopyWebhook(product)}
                            className="h-10 px-4 rounded-lg bg-[#4A0D2E] hover:bg-[#3A0924] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Copiada!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copiar URL</span>
                              </>
                            )}
                          </button>
                        </div>

                        <p className="text-[11px] text-[#7A6671] leading-relaxed">
                          Compatível com Kiwify, Hotmart, Cakto, Kirvano, Eduzz e payloads JSON com o campo <code className="font-mono text-[#4A0D2E]">email</code> (ou <code className="font-mono text-[#4A0D2E]">customer.email</code>). Aprovações liberam automaticamente; reembolsos/cancelamentos revogam o acesso.
                        </p>

                        {/* Local Webhook Simulator */}
                        <div className="pt-3 border-t border-[#4A0D2E]/8 flex flex-col sm:flex-row gap-2 sm:items-center">
                          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A0D2E] shrink-0">
                            <FlaskConical className="w-3.5 h-3.5 text-[#F9412E]" />
                            <span>Testar liberação:</span>
                          </div>
                          <input
                            type="email"
                            value={testEmailByProduct[product.id] || ''}
                            onChange={(e) =>
                              setTestEmailByProduct((prev) => ({
                                ...prev,
                                [product.id]: e.target.value,
                              }))
                            }
                            placeholder="ex.: teste@colae.com"
                            className="flex-1 h-9 px-3 rounded-lg bg-white border border-[#4A0D2E]/15 text-xs"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSimulateWebhook(product.id, 'grant')}
                              className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              Liberar (compra)
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSimulateWebhook(product.id, 'revoke')}
                              className="h-9 px-3 rounded-lg border border-[#C82315]/30 text-[#C82315] hover:bg-[#FFF3F1] text-xs font-semibold cursor-pointer"
                            >
                              Revogar
                            </button>
                          </div>
                        </div>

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

      {/* 4. Recent Webhook Events Log */}
      {webhookLogs.length > 0 && (
        <section className="rounded-2xl bg-white border border-[#4A0D2E]/10 p-5 sm:p-6 space-y-3">
          <h2 className="font-display font-bold text-base text-[#4A0D2E]">
            Últimos eventos de webhook
          </h2>
          <div className="divide-y divide-[#4A0D2E]/8">
            {webhookLogs.slice(0, 10).map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className={`px-2 py-0.5 rounded-md font-semibold ${
                      log.action === 'grant'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-[#FFF3F1] text-[#C82315]'
                    }`}
                  >
                    {log.action === 'grant' ? 'Liberado' : 'Revogado'}
                  </span>
                  <span className="font-semibold text-[#2C081C] truncate">{log.email}</span>
                  <span className="text-[#7A6671]">· {log.productTitle}</span>
                  <span className="text-[#9E8B95] font-mono">({log.sourceEvent})</span>
                </div>
                <span className="text-[#7A6671] tabular-nums shrink-0">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
