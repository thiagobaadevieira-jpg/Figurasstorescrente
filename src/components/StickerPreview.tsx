import { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import type { Sticker } from '../types';
import { getStickerObjectUrl } from '../utils/stickerPng';

interface StickerPreviewProps {
  sticker: Sticker;
  className?: string;
}

export function StickerPreview({ sticker, className = '' }: StickerPreviewProps) {
  const preview=sticker.imageUrl?.replace('/uploads/','/preview/');
  const [src, setSrc] = useState<string | null>(
    sticker.kind === 'upload' && sticker.imageUrl ? preview! : null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (sticker.kind === 'upload' && sticker.imageUrl) {
      setSrc(preview!);
      return;
    }

    getStickerObjectUrl(sticker)
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [sticker]);

  if (failed) {
    return (
      <div className={`flex flex-col items-center justify-center gap-1.5 text-center p-3 text-[#8A7580] ${className}`}>
        <ImageIcon className="w-6 h-6 opacity-70" />
        <span className="text-xs font-medium line-clamp-2">{sticker.title}</span>
      </div>
    );
  }

  if (!src) {
    return (
      <div className={`w-full h-full flex items-center justify-center ${className}`}>
        <div className="w-16 h-16 rounded-2xl bg-white/10 animate-pulse" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={sticker.title}
      loading="lazy"
      draggable={false}
      referrerPolicy="no-referrer"
      onContextMenu={(e) => e.preventDefault()}
      onError={() => setFailed(true)}
      className={`no-save-callout w-full h-full object-contain select-none pointer-events-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.16)] ${className}`}
    />
  );
}
