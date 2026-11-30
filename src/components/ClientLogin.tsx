import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Lock, Mail } from 'lucide-react';
import { api, type PublicSettingsResponse } from '../api';
import type { Sticker } from '../types';
import { BrandLogo } from './BrandLogo';
import { StickerPreview } from './StickerPreview';

interface ClientLoginProps {
  onSuccess: (email: string) => void;
  onOpenAdmin: () => void;
}

const SHOWCASE_STICKERS: Sticker[] = [
  { id: 'prev-1', categoryId: 'cat-bom-dia', title: 'Bom dia!', kind: 'preset', presetKey: 'bom-dia-script', copyCount: 0, createdAt: '' },
  { id: 'prev-2', categoryId: 'cat-engajamento', title: 'Link aqui ↓', kind: 'preset', presetKey: 'link-aqui', copyCount: 0, createdAt: '' },
  { id: 'prev-3', categoryId: 'cat-vendas', title: 'Novidade!', kind: 'preset', presetKey: 'novidade-badge', copyCount: 0, createdAt: '' },
  { id: 'prev-4', categoryId: 'cat-estetica', title: 'Mood de hoje', kind: 'preset', presetKey: 'mood-hoje', copyCount: 0, createdAt: '' },
  { id: 'prev-5', categoryId: 'cat-fds', title: 'Sextou!', kind: 'preset', presetKey: 'sextou-coral', copyCount: 0, createdAt: '' },
  { id: 'prev-6', categoryId: 'cat-estetica', title: 'Bastidores', kind: 'preset', presetKey: 'bastidores-fita', copyCount: 0, createdAt: '' },
];

export function ClientLogin({ onSuccess, onOpenAdmin }: ClientLoginProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<PublicSettingsResponse | null>(null);

  useEffect(() => {
    api.getPublicSettings().then(setInfo).catch(() => undefined);
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Digite seu e-mail para acessar as figurinhas.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.clientAccess(trimmed);
      onSuccess(result.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível validar seu e-mail.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFBF9] text-[#2C081C]">
      {/* Top Bar Contract: 3 zones, single row, no extra badges */}
      <header className="sticky top-0 z-30 h-16 bg-[#FCFBF9]/95 backdrop-blur-md border-b border-[#4A0D2E]/8">
        <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-8">
          <a href="#topo" className="inline-flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E] rounded-lg">
            <BrandLogo size="md" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#6E5A65]">
            <a href="#acesso" className="hover:text-[#4A0D2E] transition-colors whitespace-nowrap shrink-0">
              Acessar
            </a>
            <a href="#como-funciona" className="hover:text-[#4A0D2E] transition-colors whitespace-nowrap shrink-0">
              Como funciona
            </a>
            <a href="#previa" className="hover:text-[#4A0D2E] transition-colors whitespace-nowrap shrink-0">
              Prévia PNG
            </a>
          </nav>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl border border-[#4A0D2E]/15 bg-white text-sm font-medium text-[#4A0D2E] hover:border-[#4A0D2E]/35 hover:bg-[#FAF6F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E]"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Painel Admin</span>
          </button>
        </div>
      </header>

      <main id="topo" className="flex-1">
        {/* Hero Split — balanced 2-column layout with items-stretch */}
        <section id="acesso" className="max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Left column: Focal entry form */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#F9412E] mb-3">
                Biblioteca de figurinhas PNG para Instagram Stories
              </p>

              <h1 className="font-display font-extrabold text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.06] tracking-[-0.025em] text-[#4A0D2E] max-w-xl">
                Escolha a categoria, clique na figurinha e cole nos Stories.
              </h1>

              <p className="mt-5 text-base leading-relaxed text-[#6E5A65] max-w-lg">
                {info?.welcomeMessage ||
                  'Acesse com seu e-mail para navegar pelas categorias e copiar figurinhas em PNG com fundo transparente em um único toque.'}
              </p>

              {/* Email-Only Access Form */}
              <form onSubmit={handleSubmit} className="mt-8 max-w-lg space-y-3.5" noValidate>
                <div>
                  <label htmlFor="client-email" className="block text-sm font-semibold text-[#4A0D2E] mb-2">
                    Seu e-mail de acesso
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8E7784] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="client-email"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      placeholder="nome@exemplo.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      className="w-full h-13 pl-11 pr-4 rounded-xl bg-white border border-[#4A0D2E]/18 text-[15px] text-[#2C081C] placeholder:text-[#9E8B95] focus:outline-none focus:border-[#F9412E] focus:ring-3 focus:ring-[#F9412E]/15 transition-all"
                      required
                    />
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-sm font-medium text-[#C82315]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-13 px-6 rounded-xl bg-[#F9412E] hover:bg-[#E13220] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#F9412E]"
                >
                  <span>{submitting ? 'Verificando acesso...' : 'Acessar figurinhas'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Quiet unboxed metadata line (zero pills) */}
              <div className="mt-6 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-[#7A6671] tabular-nums">
                <span>{info ? `${info.categoryCount} categorias` : 'Categorias organizadas'}</span>
                <span aria-hidden="true">·</span>
                <span>{info ? `${info.stickerCount} figurinhas PNG` : 'PNG transparente'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {info?.accessMode === 'restricted'
                    ? 'Acesso exclusivo para e-mails liberados'
                    : 'Sem senha — entre apenas com seu e-mail'}
                </span>
              </div>
            </div>

            {/* Right column: Tactile Stories PNG Sticker Showcase */}
            <div id="previa" className="lg:col-span-6 flex">
              <div className="w-full rounded-3xl bg-[#1F121A] border border-[#4A0D2E]/15 p-6 sm:p-8 flex flex-col justify-between min-h-[420px]">
                <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/10">
                  <div>
                    <p className="text-sm font-semibold text-white">Prévia em fundo escuro</p>
                    <p className="text-xs text-white/60 mt-0.5">
                      PNG transparente pronto para colar em fotos e vídeos
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[#FFB7A8] whitespace-nowrap">
                    1 toque = copiado
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-6 my-auto">
                  {SHOWCASE_STICKERS.map((sticker) => (
                    <div
                      key={sticker.id}
                      className="aspect-square rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3 flex items-center justify-center transition-transform duration-200 hover:scale-[1.04]"
                    >
                      <StickerPreview sticker={sticker} />
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-white/65">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#F9412E]" />
                    <span>Compatível com Instagram Stories (iOS e Android)</span>
                  </span>
                  <span className="text-white/45">Formato PNG transparente</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works — clean 3-column editorial strip */}
        <section id="como-funciona" className="border-t border-[#4A0D2E]/8 bg-white">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#4A0D2E]">
              Simples do clique ao Story
            </h2>
            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-[#F9412E] tabular-nums">01.</p>
                <h3 className="font-display font-bold text-lg text-[#4A0D2E]">
                  Acesso rápido só com e-mail
                </h3>
                <p className="text-sm leading-relaxed text-[#6E5A65]">
                  Nada de senhas complicadas. Digite seu e-mail uma vez e navegue livremente por toda a biblioteca.
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-semibold text-[#F9412E] tabular-nums">02.</p>
                <h3 className="font-display font-bold text-lg text-[#4A0D2E]">
                  Escolha a categoria do momento
                </h3>
                <p className="text-sm leading-relaxed text-[#6E5A65]">
                  Encontre figurinhas organizadas por tema — bom dia, vendas, agenda, bastidores, engajamento e mais.
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-semibold text-[#F9412E] tabular-nums">03.</p>
                <h3 className="font-display font-bold text-lg text-[#4A0D2E]">
                  Clique para copiar o PNG
                </h3>
                <p className="text-sm leading-relaxed text-[#6E5A65]">
                  Um clique copia a imagem transparente para a área de transferência. Abra os Stories e cole direto na tela.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#4A0D2E]/8 bg-[#FCFBF9]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#7A6671]">
          <span>Colaê — Figurinhas em PNG para Stories</span>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="font-medium text-[#4A0D2E] hover:text-[#F9412E] transition-colors cursor-pointer"
          >
            Entrar no painel administrativo
          </button>
        </div>
      </footer>
    </div>
  );
}
