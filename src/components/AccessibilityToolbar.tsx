import React, { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  Contrast,
  Link2,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { A11yFontScale, AccessibilityPrefs, AppLanguage } from '../types';

const STORAGE_KEY = 'egov_a11y_prefs';

const DEFAULT_PREFS: AccessibilityPrefs = {
  fontScale: 'md',
  highContrast: false,
  reduceMotion: false,
  underlineLinks: false,
};

const SCALE_MAP: Record<A11yFontScale, string> = {
  sm: '14.5px',
  md: '16px',
  lg: '18px',
  xl: '20px',
};

const tr = (lang: AppLanguage, si: string, en: string, ta: string) =>
  lang === 'si' ? si : lang === 'ta' ? ta : en;

function readPrefs(): AccessibilityPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<AccessibilityPrefs>;
    return {
      fontScale:
        parsed.fontScale && parsed.fontScale in SCALE_MAP ? parsed.fontScale : 'md',
      highContrast: Boolean(parsed.highContrast),
      reduceMotion: Boolean(parsed.reduceMotion),
      underlineLinks: Boolean(parsed.underlineLinks),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function applyPrefsToDom(prefs: AccessibilityPrefs, lang: AppLanguage) {
  const root = document.documentElement;
  root.lang = lang;
  root.style.fontSize = SCALE_MAP[prefs.fontScale] || '16px';
  root.classList.toggle('a11y-high-contrast', prefs.highContrast);
  root.classList.toggle('a11y-reduce-motion', prefs.reduceMotion);
  root.classList.toggle('a11y-underline-links', prefs.underlineLinks);
}

interface AccessibilityToolbarProps {
  lang: AppLanguage;
  compact?: boolean;
}

export const AccessibilityToolbar: React.FC<AccessibilityToolbarProps> = ({
  lang,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<AccessibilityPrefs>(() =>
    typeof window !== 'undefined' ? readPrefs() : DEFAULT_PREFS
  );
  const [speaking, setSpeaking] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    applyPrefsToDom(prefs, lang);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs, lang]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const handleReadAloud = () => {
    setSpeechNotice(null);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechNotice(
        tr(
          lang,
          'මෙම බ්‍රව්සරය හඬින් කියවීමේ (Text-to-Speech) පහසුකමට සහය නොදක්වයි.',
          'Text-to-speech is not supported in this browser.',
          'இந்த உலாவி உரை-க்கு-பேச்சு வசதியை ஆதரிக்கவில்லை.'
        )
      );
      return;
    }

    if (speaking) {
      stopSpeech();
      return;
    }

    const mainEl = document.getElementById('main-content') || document.body;
    const text = (mainEl.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    if (!text) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-LK' : 'en-US';
    utterance.lang = targetLang;
    utterance.rate = 0.95;

    const voices = window.speechSynthesis.getVoices();
    const matchingVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => {
      setSpeaking(false);
      setSpeechNotice(
        tr(
          lang,
          'ඔබගේ උපාංගයේ මෙම භාෂාවට අදාළ හඬ (voice) නොමැති විය හැක.',
          'No matching voice available on this device for the selected language.',
          'தேர்ந்தெடுக்கப்பட்ட மொழிக்கான குரல் இந்த சாதனத்தில் இல்லை.'
        )
      );
    };

    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const resetAll = () => {
    stopSpeech();
    setSpeechNotice(null);
    setPrefs(DEFAULT_PREFS);
  };

  const hasCustomPrefs =
    prefs.fontScale !== 'md' ||
    prefs.highContrast ||
    prefs.reduceMotion ||
    prefs.underlineLinks;

  return (
    <div ref={containerRef} className="relative no-print">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={tr(
          lang,
          'W3C ප්‍රවේශ්‍යතා මෙවලම්',
          'W3C Accessibility Options',
          'W3C அணுகல்தன்மை கருவிகள்'
        )}
        title={tr(
          lang,
          'W3C / WCAG 2.1 AA ප්‍රවේශ්‍යතා මෙවලම්',
          'W3C / WCAG 2.1 AA Accessibility',
          'W3C / WCAG 2.1 AA அணுகல்தன்மை'
        )}
        className={`inline-flex items-center gap-1.5 rounded-full border transition font-semibold ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-1.5 text-xs sm:text-sm'
        } ${
          open || hasCustomPrefs
            ? 'border-violet-500 bg-violet-600 text-white shadow-sm'
            : 'border-violet-200/80 bg-white/80 text-slate-700 hover:bg-violet-50 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <Accessibility className="h-4 w-4 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>
          {tr(lang, 'ප්‍රවේශ්‍යතාව', 'W3C', 'அணுகல்')}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={tr(
            lang,
            'ප්‍රවේශ්‍යතා සැකසුම්',
            'Accessibility Settings',
            'அணுகல்தன்மை அமைப்புகள்'
          )}
          className="absolute right-0 z-[120] mt-2 w-72 sm:w-80 rounded-2xl border border-violet-200/80 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900 text-slate-800 dark:text-slate-100"
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Accessibility className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              <div>
                <h2 className="text-sm font-bold leading-tight">
                  {tr(lang, 'W3C ප්‍රවේශ්‍යතා මෙවලම්', 'W3C Accessibility', 'W3C அணுகல்தன்மை')}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  WCAG 2.1 AA · {lang.toUpperCase()}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={tr(lang, 'වසන්න', 'Close', 'மூடு')}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tr(lang, 'අකුරු ප්‍රමාණය (Text Size)', 'Text Size', 'எழுத்து அளவு')}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'sm', label: 'A-' },
                    { id: 'md', label: 'A' },
                    { id: 'lg', label: 'A+' },
                    { id: 'xl', label: 'A++' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, fontScale: item.id }))}
                    aria-pressed={prefs.fontScale === item.id}
                    className={`rounded-lg border py-1.5 text-xs font-bold transition ${
                      prefs.fontScale === item.id
                        ? 'border-violet-600 bg-violet-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, highContrast: !p.highContrast }))}
                aria-pressed={prefs.highContrast}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  prefs.highContrast
                    ? 'border-violet-600 bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Contrast className="h-4 w-4" />
                  {tr(lang, 'ඉහළ වර්ණ වෙනස (High Contrast)', 'High Contrast', 'அதிக மாறுபாடு')}
                </span>
                <span>{prefs.highContrast ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, underlineLinks: !p.underlineLinks }))}
                aria-pressed={prefs.underlineLinks}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  prefs.underlineLinks
                    ? 'border-violet-600 bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Link2 className="h-4 w-4" />
                  {tr(lang, 'සබැඳි යටින් ඉරි (Underline Links)', 'Underline Links', 'இணைப்புகளுக்கு அடிக்கோடு')}
                </span>
                <span>{prefs.underlineLinks ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setPrefs((p) => ({ ...p, reduceMotion: !p.reduceMotion }))}
                aria-pressed={prefs.reduceMotion}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  prefs.reduceMotion
                    ? 'border-violet-600 bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4" />
                  {tr(lang, 'චලන අවම කරන්න (Reduce Motion)', 'Reduce Motion', 'அசைவுகளைக் குறை')}
                </span>
                <span>{prefs.reduceMotion ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
              <button
                type="button"
                onClick={handleReadAloud}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  speaking
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'bg-violet-600 text-white hover:bg-violet-700'
                }`}
              >
                {speaking ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-4 w-4" />}
                {speaking
                  ? tr(lang, 'කියවීම නවතන්න', 'Stop Reading', 'படிப்பதை நிறுத்து')
                  : tr(lang, 'පිටුව හඬින් කියවන්න (Read Aloud)', 'Read Page Aloud', 'பக்கத்தைக் குரலில் படி')}
              </button>
              {speechNotice && (
                <p className="mt-2 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  {speechNotice}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={resetAll}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {tr(lang, 'සාමාන්‍ය තත්ත්වයට ගන්න', 'Reset Defaults', 'இயல்புநிலைக்கு மீட்டமை')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
