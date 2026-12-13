import { useState } from 'react';
import { PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'subtle';
  className?: string;
}

export function PWAInstallButton({
  variant = 'subtle',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Automatically hide once running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  async function handleClick() {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  }

  const buttonStyles =
    variant === 'primary'
      ? 'bg-[#4A0D2E] hover:bg-[#3A0924] text-white'
      : 'border border-[#4A0D2E]/18 bg-white hover:bg-[#FAF6F2] text-[#4A0D2E]';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F9412E] ${buttonStyles} ${className}`}
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>{isIOS ? 'Instalar no iPhone' : 'Instalar app'}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#4A0D2E]/12 p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="pwa-install-title"
                  className="font-display font-bold text-lg text-[#4A0D2E]"
                >
                  Adicionar a Colaê na tela inicial
                </h3>
                <p className="mt-1 text-xs text-[#6E5A65]">
                  Acesse suas figurinhas em tela cheia como um aplicativo nativo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar instruções"
                className="p-1.5 rounded-lg text-[#6E5A65] hover:bg-[#F5F1EC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-5 space-y-3.5 text-sm text-[#2C081C]">
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-lg bg-[#F9412E]/12 text-[#F9412E] flex items-center justify-center shrink-0 mt-0.5">
                    <Share className="w-4 h-4" />
                  </span>
                  <span>
                    Abra este site no <strong>Safari</strong> e toque no botão{' '}
                    <strong>Compartilhar</strong> na barra inferior.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-lg bg-[#F9412E]/12 text-[#F9412E] flex items-center justify-center shrink-0 mt-0.5">
                    <PlusSquare className="w-4 h-4" />
                  </span>
                  <span>
                    Role a lista e toque em <strong>Adicionar à Tela de Início</strong>, depois confirme em <strong>Adicionar</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-5 space-y-3 text-sm text-[#2C081C]">
                <li className="flex items-start gap-3">
                  <span className="font-display font-bold text-sm text-[#F9412E] tabular-nums mt-0.5">
                    01.
                  </span>
                  <span>
                    Abra o menu do navegador (<strong>⋮</strong> no Chrome/Android ou o ícone de instalação na barra de endereços no computador).
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-display font-bold text-sm text-[#F9412E] tabular-nums mt-0.5">
                    02.
                  </span>
                  <span>
                    Toque em <strong>Instalar aplicativo</strong> ou{' '}
                    <strong>Adicionar à tela inicial</strong> para abrir a Colaê direto pelo ícone.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full h-11 rounded-xl bg-[#F9412E] hover:bg-[#E13220] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
