import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-[#4A0D2E] text-white px-3.5 py-2 text-xs font-medium shadow-lg border border-white/15"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#FFD166] shrink-0" />
      <span>Modo offline — usando figurinhas em cache</span>
    </div>
  );
}
