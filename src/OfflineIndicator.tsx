import React from 'react';
import { WifiOff } from 'lucide-react';
import { AppLanguage } from '../types';
import { t } from '../utils/i18n';
import { useOnlineStatus } from '../hooks/usePWAInstall';

interface OfflineIndicatorProps {
  lang?: AppLanguage;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang = 'si' }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 no-print flex items-center gap-2 rounded-full bg-amber-600/95 text-white px-3.5 py-1.5 text-[11px] font-semibold shadow-lg backdrop-blur-md border border-amber-300/40 max-w-[92vw]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 animate-pulse" />
      <span className="truncate">
        {t(
          lang,
          'අන්තර්ජාල සබඳතාව නැත — Offline Mode (සුරැකි දත්ත පෙන්වයි)',
          'Offline Mode — Cached data is being used.',
          'இணைய இணைப்பு இல்லை — சேமிக்கப்பட்ட தரவு காட்டப்படுகிறது.'
        )}
      </span>
    </div>
  );
};
