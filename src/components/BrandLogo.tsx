import { useState } from 'react';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ className = '', size = 'md' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  const heightClass =
    size === 'sm' ? 'h-8' : size === 'lg' ? 'h-12 sm:h-14' : 'h-10';

  if (failed) {
    return (
      <span
        className={`inline-flex items-center font-display font-extrabold tracking-tight text-[#4A0D2E] whitespace-nowrap shrink-0 ${
          size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-xl' : 'text-2xl'
        } ${className}`}
      >
        colaê
      </span>
    );
  }

  return (
    <img
      src="/assets/aistudio/image_bb46d540.png"
      alt="Colaê"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${heightClass} w-auto object-contain mix-blend-multiply select-none shrink-0 ${className}`}
    />
  );
}
