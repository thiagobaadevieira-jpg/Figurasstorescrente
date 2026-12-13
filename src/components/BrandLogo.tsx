import { useState } from 'react';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ className = '', size = 'md' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  const sizeClass =
    size === 'sm'
      ? 'h-7'
      : size === 'lg'
        ? 'h-11 sm:h-13'
        : 'h-9';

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
    <span
      className={`relative inline-block overflow-hidden aspect-[847/215] select-none shrink-0 ${sizeClass} ${className}`}
    >
      <img
        src="/assets/aistudio/convert_a3dda49f.webp"
        alt="Colaê"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="absolute max-w-none w-[157.02%] h-[232.56%] -left-[26.92%] -top-[71.63%] pointer-events-none"
      />
    </span>
  );
}
