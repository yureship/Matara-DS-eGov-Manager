import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { AppLanguage } from '../types';
import { t } from '../utils/i18n';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang?: AppLanguage;
  variant?: 'sidebar' | 'floating' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang = 'si',
  variant = 'sidebar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const label = isIOS
    ? t(lang, 'iPhone / iPad App ස්ථාපනය', 'Install on iOS', 'iOS-இல் நிறுவவும்')
    : t(lang, 'App එක Install කරන්න', 'Install e-Gov App', 'App-ஐ நிறுவவும்');

  const shortLabel = isIOS
    ? t(lang, 'App ස්ථාපනය', 'Install', 'நிறுவவும்')
    : t(lang, 'App Install', 'Install App', 'நிறுவவும்');

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'sidebar' && (
        <div className="px-3 pt-2 pb-3 border-t border-white/15 shrink-0">
          <button
            type="button"
            onClick={handleClick}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400/20 via-indigo-400/20 to-purple-300/20 hover:from-cyan-400/30 hover:to-purple-300/30 border border-cyan-300/40 text-white shadow-sm transition-all cursor-pointer"
          >
            <img
              src="/pwa-192x192.png"
              alt="e-Gov Manager"
              className="w-7 h-7 rounded-lg shadow-sm shrink-0 object-cover"
            />
            <div className="min-w-0 flex-1 text-left">
              <div className="text-[11px] font-bold leading-tight truncate">{label}</div>
              <div className="text-[9px] text-cyan-100/90 leading-tight truncate">
                e-Gov Manager · Chrome / Mobile
              </div>
            </div>
            <Download className="w-4 h-4 text-cyan-200 shrink-0" />
          </button>
        </div>
      )}

      {variant === 'floating' && (
        <button
          type="button"
          onClick={handleClick}
          className="fixed bottom-4 left-4 z-40 no-print flex items-center gap-2.5 pl-2 pr-3.5 py-2 rounded-2xl bg-indigo-950/92 hover:bg-indigo-900 text-white border border-cyan-400/45 shadow-xl shadow-indigo-950/40 backdrop-blur-md transition-all cursor-pointer"
        >
          <img
            src="/pwa-192x192.png"
            alt="e-Gov Manager"
            className="w-8 h-8 rounded-xl shadow-sm shrink-0 object-cover"
          />
          <div className="text-left leading-tight">
            <div className="text-[11px] font-bold whitespace-nowrap">{shortLabel}</div>
            <div className="text-[9px] text-cyan-200/90 whitespace-nowrap">e-Gov Manager</div>
          </div>
          <Download className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
        </button>
      )}

      {variant === 'compact' && (
        <button
          type="button"
          onClick={handleClick}
          title={label}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-700 hover:from-indigo-700 hover:to-purple-800 text-white text-[11px] font-semibold shadow-sm transition-all cursor-pointer shrink-0"
        >
          {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline whitespace-nowrap">{shortLabel}</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="e-Gov Manager"
                  className="w-12 h-12 rounded-2xl shadow-md shrink-0 object-cover"
                />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    e-Gov Manager
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t(
                      lang,
                      'iPhone / iPad මත ස්ථාපනය කරන්න',
                      'Install on iPhone / iPad',
                      'iPhone / iPad-இல் நிறுவவும்'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40">
                <span className="font-bold text-indigo-700 dark:text-cyan-300 shrink-0">1.</span>
                <p>
                  {t(
                    lang,
                    'Safari බ්‍රවුසරයේ පහළ තීරුවේ ඇති Share',
                    'Tap the Share button in the Safari toolbar',
                    'Safari கருவிப்பட்டியில் உள்ள Share பொத்தானைத் தட்டவும்'
                  )}{' '}
                  <Share className="inline w-3.5 h-3.5 text-indigo-600 dark:text-cyan-300 -mt-0.5" />{' '}
                  {t(lang, 'බොත්තම ඔබන්න.', '.', '.')}
                </p>
              </div>
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40">
                <span className="font-bold text-indigo-700 dark:text-cyan-300 shrink-0">2.</span>
                <p>
                  {t(
                    lang,
                    'පහළට ගොස් "Add to Home Screen" තෝරන්න.',
                    'Scroll down and tap "Add to Home Screen".',
                    'கீழே உருட்டி "Add to Home Screen" என்பதைத் தேர்ந்தெடுக்கவும்.'
                  )}
                </p>
              </div>
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40">
                <span className="font-bold text-indigo-700 dark:text-cyan-300 shrink-0">3.</span>
                <p>
                  {t(
                    lang,
                    'ඉහළ දකුණේ "Add" ඔබා e-Gov Manager Home Screen එකට එක් කරන්න.',
                    'Tap "Add" in the top-right corner to finish installing.',
                    'நிறுவலை முடிக்க மேல் வலதுபுறத்தில் "Add" என்பதைத் தட்டவும்.'
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded-xl bg-indigo-700 hover:bg-indigo-800 py-2 text-xs font-semibold text-white transition cursor-pointer"
            >
              {t(lang, 'හරි (Close)', 'Got it', 'மூடு')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
