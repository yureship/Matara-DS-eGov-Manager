import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Accessibility,
  Contrast,
  Link2,
  Loader2,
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

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binaryStr = window.atob(base64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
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
  const [loadingVoice, setLoadingVoice] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; right: number; maxHeight: number }>({
    top: 64,
    right: 16,
    maxHeight: 520,
  });

  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopSpeech = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setLoadingVoice(false);
    setSpeaking(false);
  }, []);

  const updatePopoverPosition = useCallback(() => {
    if (typeof window === 'undefined' || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const top = Math.min(rect.bottom + 8, Math.max(12, window.innerHeight - 280));
    const desiredRight = window.innerWidth - rect.right;
    const right = Math.max(12, Math.min(desiredRight, Math.max(12, window.innerWidth - 332)));
    const maxHeight = Math.max(240, window.innerHeight - top - 14);
    setPopoverPos({ top, right, maxHeight });
  }, []);

  useEffect(() => {
    applyPrefsToDom(prefs, lang);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [prefs, lang]);

  // Stop active playback when language changes so the next read matches the new language
  useEffect(() => {
    stopSpeech();
    setSpeechNotice(null);
  }, [lang, stopSpeech]);

  useEffect(() => {
    if (!open) return;
    updatePopoverPosition();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inBtn = buttonRef.current?.contains(target);
      const inDialog = dialogRef.current?.contains(target);
      if (!inBtn && !inDialog) {
        setOpen(false);
      }
    };
    const onReposition = () => updatePopoverPosition();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, updatePopoverPosition]);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, [stopSpeech]);

  const tryBrowserSpeechFallback = (text: string): boolean => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    const voices = window.speechSynthesis.getVoices();
    const matchingVoice = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
    if (!matchingVoice && lang !== 'en') return false;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'si' ? 'si-LK' : lang === 'ta' ? 'ta-LK' : 'en-US';
    utterance.rate = 0.95;
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    } else {
      const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (enVoice) utterance.voice = enVoice;
    }
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
    return true;
  };

  const handleReadAloud = async () => {
    setSpeechNotice(null);

    if (speaking || loadingVoice) {
      stopSpeech();
      return;
    }

    const mainEl = document.getElementById('main-content') || document.body;
    const text = (mainEl.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 900);
    if (!text) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingVoice(true);

    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang }),
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };

      if (!res.ok || !data.audioBase64) {
        if (tryBrowserSpeechFallback(text)) {
          setLoadingVoice(false);
          return;
        }
        setLoadingVoice(false);
        setSpeechNotice(
          data.error ||
            tr(
              lang,
              'මෙම භාෂාව සඳහා හඬ සේවාව මේ මොහොතේ ලබාගත නොහැක. මඳ වේලාවකින් නැවත උත්සාහ කරන්න.',
              'Voice service is currently unavailable. Please try again shortly.',
              'குரல் சேவை தற்போது கிடைக்கவில்லை. சற்று நேரத்தில் மீண்டும் முயற்சிக்கவும்.'
            )
        );
        return;
      }

      const blobUrl = base64ToBlobUrl(data.audioBase64, data.mimeType || 'audio/wav');
      audioUrlRef.current = blobUrl;
      const audio = new Audio(blobUrl);
      audioRef.current = audio;

      audio.onended = () => {
        stopSpeech();
      };
      audio.onerror = () => {
        stopSpeech();
        setSpeechNotice(
          tr(
            lang,
            'හඬ ධාවනය කිරීමේදී දෝෂයක් ඇති විය.',
            'Unable to play generated voice audio.',
            'உருவாக்கப்பட்ட ஒலியை இயக்க முடியவில்லை.'
          )
        );
      };

      setLoadingVoice(false);
      setSpeaking(true);
      await audio.play();
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      if (tryBrowserSpeechFallback(text)) {
        setLoadingVoice(false);
        return;
      }
      setLoadingVoice(false);
      setSpeaking(false);
      setSpeechNotice(
        tr(
          lang,
          'අන්තර්ජාල සම්බන්ධතාව හෝ හඬ සේවාව පරීක්ෂා කර නැවත උත්සාහ කරන්න.',
          'Could not reach voice synthesis service. Please check connection and retry.',
          'குரல் சேவையை அணுக முடியவில்லை. மீண்டும் முயற்சிக்கவும்.'
        )
      );
    } finally {
      abortRef.current = null;
    }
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

  const dialogContent = open ? (
    <div
      ref={dialogRef}
      role="dialog"
      aria-label={tr(
        lang,
        'ප්‍රවේශ්‍යතා සැකසුම්',
        'Accessibility Settings',
        'அணுகல்தன்மை அமைப்புகள்'
      )}
      style={{
        top: `${popoverPos.top}px`,
        right: `${popoverPos.right}px`,
        maxHeight: `${popoverPos.maxHeight}px`,
      }}
      className="fixed z-[9990] w-[calc(100vw-1.5rem)] max-w-[320px] overflow-y-auto rounded-2xl border border-violet-200/90 bg-white p-3.5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 text-slate-800 dark:text-slate-100 no-print"
    >
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Accessibility className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" />
          <div>
            <h2 className="text-sm font-bold leading-tight">
              {tr(lang, 'W3C ප්‍රවේශ්‍යතා මෙවලම්', 'W3C Accessibility', 'W3C அணுகல்தன்மை')}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              WCAG 2.1 AA · {lang === 'si' ? 'සිංහල' : lang === 'ta' ? 'தமிழ்' : 'English'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label={tr(lang, 'වසන්න', 'Close', 'மூடு')}
          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2.5">
        <div>
          <p className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                className={`rounded-lg border py-1.5 text-xs font-bold transition cursor-pointer ${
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
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              prefs.highContrast
                ? 'border-violet-600 bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <Contrast className="h-4 w-4 shrink-0" />
              {tr(lang, 'ඉහළ වර්ණ වෙනස (High Contrast)', 'High Contrast', 'அதிக மாறுபாடு')}
            </span>
            <span>{prefs.highContrast ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPrefs((p) => ({ ...p, underlineLinks: !p.underlineLinks }))}
            aria-pressed={prefs.underlineLinks}
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              prefs.underlineLinks
                ? 'border-violet-600 bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <Link2 className="h-4 w-4 shrink-0" />
              {tr(lang, 'සබැඳි යටින් ඉරි (Underline Links)', 'Underline Links', 'இணைப்புகளுக்கு அடிக்கோடு')}
            </span>
            <span>{prefs.underlineLinks ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPrefs((p) => ({ ...p, reduceMotion: !p.reduceMotion }))}
            aria-pressed={prefs.reduceMotion}
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              prefs.reduceMotion
                ? 'border-violet-600 bg-violet-50 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200'
                : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" />
              {tr(lang, 'චලන අවම කරන්න (Reduce Motion)', 'Reduce Motion', 'அசைவுகளைக் குறை')}
            </span>
            <span>{prefs.reduceMotion ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <div className="border-t border-slate-200 pt-2.5 dark:border-slate-700">
          <button
            type="button"
            onClick={handleReadAloud}
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
              speaking || loadingVoice
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-violet-600 text-white hover:bg-violet-700'
            }`}
          >
            {loadingVoice ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            ) : speaking ? (
              <Square className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Volume2 className="h-4 w-4 shrink-0" />
            )}
            <span>
              {loadingVoice
                ? tr(
                    lang,
                    'සිංහල හඬ සකසමින්...',
                    'Preparing voice...',
                    'தமிழ் குரல் தயாராகிறது...'
                  )
                : speaking
                  ? tr(lang, 'කියවීම නවතන්න', 'Stop Reading', 'படிப்பதை நிறுத்து')
                  : tr(
                      lang,
                      'පිටුව හඬින් කියවන්න (සිංහල)',
                      'Read Page Aloud (English)',
                      'பக்கத்தைக் குரலில் படி (தமிழ்)'
                    )}
            </span>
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
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {tr(lang, 'සාමාන්‍ය තත්ත්වයට ගන්න', 'Reset Defaults', 'இயல்புநிலைக்கு மீட்டமை')}
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div className="relative no-print">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (!open) updatePopoverPosition();
          setOpen((v) => !v);
        }}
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
        className={`inline-flex items-center gap-1.5 rounded-full border transition font-semibold cursor-pointer whitespace-nowrap ${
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

      {typeof document !== 'undefined' && dialogContent
        ? createPortal(dialogContent, document.body)
        : null}
    </div>
  );
};
