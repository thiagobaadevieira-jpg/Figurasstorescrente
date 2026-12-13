import { useState, type FormEvent } from 'react';
import { ArrowRight, Mail } from 'lucide-react';
import { api } from '../api';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface ClientLoginProps {
  onSuccess: (email: string) => void;
}

export function ClientLogin({ onSuccess }: ClientLoginProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Digite seu e-mail para acessar.');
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
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#FCFBF9] text-[#2C081C] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="rounded-3xl bg-white border border-[#4A0D2E]/10 p-7 sm:p-9">
          <div className="flex flex-col items-center text-center">
            <BrandLogo size="lg" />
            <h1 className="mt-5 font-display font-bold text-xl text-[#4A0D2E]">
              Acesse suas figurinhas
            </h1>
            <p className="mt-1.5 text-sm text-[#6E5A65]">
              Entre apenas com seu e-mail para copiar e colar nos Stories.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4" noValidate>
            <div>
              <label
                htmlFor="client-email"
                className="block text-sm font-semibold text-[#4A0D2E] mb-1.5"
              >
                E-mail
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
                  className="w-full h-12 pl-11 pr-4 rounded-xl bg-white border border-[#4A0D2E]/18 text-[15px] text-[#2C081C] placeholder:text-[#9E8B95] focus:outline-none focus:border-[#F9412E] focus:ring-3 focus:ring-[#F9412E]/15 transition-all"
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
              className="w-full h-12 px-6 rounded-xl bg-[#F9412E] hover:bg-[#E13220] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-[15px] inline-flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#F9412E]"
            >
              <span>{submitting ? 'Entrando...' : 'Entrar'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-4">
            <PWAInstallButton variant="subtle" className="w-full h-11" />
          </div>
        </div>
      </div>
    </div>
  );
}
