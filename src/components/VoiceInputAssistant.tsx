import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { AppLanguage } from '../types';

type SpeechLocale = 'si-LK' | 'en-US' | 'ta-LK';
type DictationEngine = 'browser' | 'ai';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

interface VoiceInputAssistantProps {
  lang: AppLanguage;
}

type TextInputElement = HTMLInputElement | HTMLTextAreaElement;

const IGNORED_INPUT_TYPES = new Set([
  'password',
  'hidden',
  'checkbox',
  'radio',
  'file',
  'submit',
  'button',
  'reset',
  'image',
  'color',
  'range',
  'date',
  'datetime-local',
  'month',
  'week',
  'time',
]);

const tr = (lang: AppLanguage, si: string, en: string, ta: string) =>
  lang === 'si' ? si : lang === 'ta' ? ta : en;

function isDictatableInput(el: EventTarget | null): el is TextInputElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.closest('[data-voice-assistant-ui="true"]')) return false;
  if (el instanceof HTMLTextAreaElement) {
    return !el.readOnly && !el.disabled;
  }
  if (el instanceof HTMLInputElement) {
    const tp = (el.type || 'text').toLowerCase();
    return !IGNORED_INPUT_TYPES.has(tp) && !el.readOnly && !el.disabled;
  }
  return false;
}

function getFieldLabelText(el: TextInputElement): string {
  const aria = el.getAttribute('aria-label');
  if (aria && aria.trim()) return aria.trim();
  const id = el.id;
  if (id) {
    const linked = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (linked?.textContent?.trim()) return linked.textContent.trim();
  }
  const wrapperLabel = el.closest('div, td, li')?.querySelector('label');
  if (wrapperLabel?.textContent?.trim()) return wrapperLabel.textContent.trim();
  if (el.placeholder?.trim()) return el.placeholder.trim();
  return el.tagName === 'TEXTAREA' ? 'Text Area' : 'Input Field';
}

function insertTextIntoReactInput(el: TextInputElement, rawChunk: string): boolean {
  if (!el || !el.isConnected) return false;
  const trimmed = rawChunk.trim();
  if (!trimmed) return false;

  const isNumberInput = el instanceof HTMLInputElement && el.type.toLowerCase() === 'number';
  const normalizedChunk = isNumberInput
    ? trimmed.replace(/[^\d.-]/g, '')
    : trimmed;
  if (!normalizedChunk) return false;

  const currentVal = el.value ?? '';
  let start = currentVal.length;
  let end = currentVal.length;
  if (!isNumberInput && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
    start = el.selectionStart;
    end = el.selectionEnd;
  }

  const before = currentVal.slice(0, start);
  const after = currentVal.slice(end);
  const needsLeadingSpace =
    !isNumberInput && before.length > 0 && !/[\s(\[{/\n-]$/.test(before) && !/^[.,;:!?)}\]/]/.test(normalizedChunk);
  const needsTrailingSpace =
    !isNumberInput && after.length > 0 && !/^[\s.,;:!?)}\]/\n-]/.test(after);

  const inserted = `${needsLeadingSpace ? ' ' : ''}${normalizedChunk}${needsTrailingSpace ? ' ' : ''}`;
  const nextVal = `${before}${inserted}${after}`;

  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (nativeSetter) {
    nativeSetter.call(el, nextVal);
  } else {
    el.value = nextVal;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));

  if (!isNumberInput) {
    try {
      const nextCaret = before.length + inserted.length;
      el.focus({ preventScroll: true });
      el.setSelectionRange(nextCaret, nextCaret);
    } catch {
      // ignore caret errors on input types without selection
    }
  }
  return true;
}

function localeFromAppLang(lang: AppLanguage): SpeechLocale {
  if (lang === 'en') return 'en-US';
  if (lang === 'ta') return 'ta-LK';
  return 'si-LK';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read audio data'));
    reader.readAsDataURL(blob);
  });
}

export const VoiceInputAssistant: React.FC<VoiceInputAssistantProps> = ({ lang }) => {
  const hasWebSpeech =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const [expanded, setExpanded] = useState(false);
  const [speechLocale, setSpeechLocale] = useState<SpeechLocale>(() => localeFromAppLang(lang));
  const [engine, setEngine] = useState<DictationEngine>(() => (hasWebSpeech ? 'browser' : 'ai'));
  const [listening, setListening] = useState(false);
  const [transcribingAi, setTranscribingAi] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [interimText, setInterimText] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [copied, setCopied] = useState(false);
  const [activeFieldLabel, setActiveFieldLabel] = useState<string>('');
  const [statusError, setStatusError] = useState<string | null>(null);

  const activeFieldRef = useRef<TextInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wantedListeningRef = useRef(false);
  const speechLocaleRef = useRef<SpeechLocale>(speechLocale);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    speechLocaleRef.current = speechLocale;
  }, [speechLocale]);

  useEffect(() => {
    setSpeechLocale(localeFromAppLang(lang));
  }, [lang]);

  // Track last focused form input/textarea anywhere in the app (including modals)
  useEffect(() => {
    const handleFocusIn = (e: FocusEvent) => {
      if (isDictatableInput(e.target)) {
        activeFieldRef.current = e.target;
        setActiveFieldLabel(getFieldLabelText(e.target));
      }
    };
    document.addEventListener('focusin', handleFocusIn, true);
    return () => {
      document.removeEventListener('focusin', handleFocusIn, true);
    };
  }, []);

  const stopAiTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecordSeconds(0);
  };

  const cleanupMediaTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  const stopListening = useCallback(() => {
    wantedListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
    stopAiTimer();
    setListening(false);
    setInterimText('');
  }, []);

  useEffect(() => {
    return () => {
      wantedListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupMediaTracks();
      stopAiTimer();
    };
  }, []);

  const deliverRecognizedText = useCallback(
    (chunk: string) => {
      const cleaned = chunk.trim();
      if (!cleaned) return;
      setLastTranscript((prev) => (prev ? `${prev} ${cleaned}` : cleaned));
      const target =
        activeFieldRef.current && activeFieldRef.current.isConnected
          ? activeFieldRef.current
          : isDictatableInput(document.activeElement)
            ? document.activeElement
            : null;
      if (target) {
        activeFieldRef.current = target;
        insertTextIntoReactInput(target, cleaned);
      }
    },
    []
  );

  const startBrowserRecognition = useCallback(
    (locale: SpeechLocale) => {
      const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechCtor) {
        setEngine('ai');
        setStatusError(
          tr(
            lang,
            'මෙම Browser එක Live Speech සඳහා සහය නොදක්වයි — AI හඬ පටිගත කිරීම භාවිතා කරන්න.',
            'Live browser speech is unavailable here — switched to AI Voice mode.',
            'நேரடி குரல் வசதி இல்லை — AI குரல் முறைக்கு மாற்றப்பட்டது.'
          )
        );
        return;
      }

      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }

      const rec = new SpeechCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = locale;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setListening(true);
        setStatusError(null);
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let finalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res?.[0]?.transcript || '';
          if (res.isFinal) {
            finalChunk += (finalChunk ? ' ' : '') + text.trim();
          } else {
            interim += (interim ? ' ' : '') + text.trim();
          }
        }
        setInterimText(interim);
        if (finalChunk.trim()) {
          deliverRecognizedText(finalChunk);
        }
      };

      rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
        const code = ev.error || 'unknown';
        if (code === 'no-speech') return;
        if (code === 'aborted' && !wantedListeningRef.current) return;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          wantedListeningRef.current = false;
          setListening(false);
          setStatusError(
            tr(
              lang,
              'Microphone අවසරය ලබා දී නැත. Browser address bar හි 🔒 අයිකනයෙන් Mic අවසරය "Allow" කරන්න.',
              'Microphone permission denied. Allow microphone access from the browser address bar.',
              'மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. உலாவியில் அனுமதிக்கவும்.'
            )
          );
          return;
        }
        if (code === 'audio-capture') {
          wantedListeningRef.current = false;
          setListening(false);
          setStatusError(
            tr(
              lang,
              'Laptop/Desktop Microphone උපාංගයක් හමු නොවීය. කරුණාකර Mic සම්බන්ධතාව පරීක්ෂා කරන්න.',
              'No microphone detected on this laptop/desktop.',
              'மைக்ரோஃபோன் கண்டறியப்படவில்லை.'
            )
          );
          return;
        }
        if (code === 'network') {
          wantedListeningRef.current = false;
          setListening(false);
          setStatusError(
            tr(
              lang,
              'Browser Live Speech සම්බන්ධ වීමට අපොහොසත් විය. "AI Voice" මාදිලිය උත්සාහ කරන්න.',
              'Browser live speech network error. Try switching to AI Voice mode.',
              'உலாவி நேரடி குரல் பிழை. AI குரல் முறையை முயற்சிக்கவும்.'
            )
          );
        }
      };

      rec.onend = () => {
        setInterimText('');
        if (wantedListeningRef.current) {
          try {
            rec.lang = speechLocaleRef.current;
            rec.start();
          } catch {
            wantedListeningRef.current = false;
            setListening(false);
          }
        } else {
          setListening(false);
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch (err) {
        wantedListeningRef.current = false;
        setListening(false);
        setStatusError(
          err instanceof Error
            ? err.message
            : tr(lang, 'Voice ආරම්භ කළ නොහැකි විය.', 'Could not start microphone.', 'குரல் தொடங்க முடியவில்லை.')
        );
      }
    },
    [deliverRecognizedText, lang]
  );

  const startAiVoiceRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStatusError(
        tr(
          lang,
          'මෙම Browser එක Microphone පටිගත කිරීමට සහය නොදක්වයි.',
          'Audio recording is not supported in this browser.',
          'இந்த உலாவியில் ஒலிப்பதிவு ஆதரிக்கப்படவில்லை.'
        )
      );
      return;
    }

    setStatusError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      mediaChunksRef.current = [];

      const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
      const recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          mediaChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stopAiTimer();
        cleanupMediaTracks();
        setListening(false);
        const blob = new Blob(mediaChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        mediaChunksRef.current = [];
        if (blob.size < 256) return;

        setTranscribingAi(true);
        try {
          const base64 = await blobToBase64(blob);
          const resp = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: recorder.mimeType || 'audio/webm',
              speechLang: speechLocaleRef.current,
            }),
          });
          const data = (await resp.json().catch(() => ({}))) as { text?: string; error?: string };
          if (!resp.ok) {
            throw new Error(data.error || `HTTP ${resp.status}`);
          }
          if (data.text?.trim()) {
            deliverRecognizedText(data.text.trim());
          } else {
            setStatusError(
              tr(
                lang,
                'පැහැදිලි හඬක් හඳුනාගත නොහැකි විය. නැවත කතා කරන්න.',
                'No clear speech detected. Please speak again.',
                'தெளிவான பேச்சு கண்டறியப்படவில்லை.'
              )
            );
          }
        } catch (err) {
          setStatusError(
            tr(
              lang,
              `AI හඬ හඳුනාගැනීම අසාර්ථක විය (${err instanceof Error ? err.message : 'Error'}). Chrome/Edge හි Live Voice භාවිතා කරන්න.`,
              `AI transcription failed (${err instanceof Error ? err.message : 'Error'}). Try Live Voice in Chrome/Edge.`,
              'AI குரல் மாற்றம் தோல்வியடைந்தது.'
            )
          );
        } finally {
          setTranscribingAi(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setListening(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev >= 44) {
            recorder.stop();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      cleanupMediaTracks();
      setListening(false);
      setStatusError(
        tr(
          lang,
          'Microphone අවසරය හෝ උපාංගය ලබාගත නොහැකි විය.',
          'Could not access laptop/desktop microphone.',
          'மைக்ரோஃபோனை அணுக முடியவில்லை.'
        )
      );
    }
  }, [deliverRecognizedText, lang]);

  const toggleVoiceCapture = useCallback(() => {
    setStatusError(null);
    if (listening) {
      stopListening();
      return;
    }
    setExpanded(true);
    if (engine === 'browser' && hasWebSpeech) {
      wantedListeningRef.current = true;
      startBrowserRecognition(speechLocaleRef.current);
    } else {
      void startAiVoiceRecording();
    }
  }, [engine, hasWebSpeech, listening, startAiVoiceRecording, startBrowserRecognition, stopListening]);

  // Global keyboard shortcut on laptop/desktop: Alt + V
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        toggleVoiceCapture();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleVoiceCapture]);

  const handleLocaleChange = (loc: SpeechLocale) => {
    setSpeechLocale(loc);
    speechLocaleRef.current = loc;
    if (listening && engine === 'browser') {
      wantedListeningRef.current = true;
      startBrowserRecognition(loc);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-voice-assistant-ui="true"
      className="fixed bottom-4 right-20 sm:bottom-5 sm:right-24 z-[115] no-print flex flex-col items-end gap-2"
    >
      {expanded && (
        <div
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).tagName !== 'TEXTAREA') {
              e.preventDefault();
            }
          }}
          className="w-[min(92vw,340px)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl p-3.5 space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
            <div className="flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-white">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  listening
                    ? 'bg-rose-600 animate-ping'
                    : transcribingAi
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-emerald-500'
                }`}
              />
              <span>
                {tr(
                  lang,
                  'හඬ මගින් දත්ත ඇතුළත් කිරීම (Voice Type)',
                  'Desktop / Laptop Voice Input',
                  'குரல் மூலம் தரவு உள்ளீடு'
                )}
              </span>
            </div>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (listening) stopListening();
                setExpanded(false);
              }}
              aria-label="Close voice panel"
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Language & Engine Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5">
              {(
                [
                  { id: 'si-LK', label: 'සිංහල' },
                  { id: 'en-US', label: 'English' },
                  { id: 'ta-LK', label: 'தமிழ்' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleLocaleChange(item.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    speechLocale === item.id
                      ? 'bg-purple-700 text-white shadow-sm'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {hasWebSpeech && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (listening) stopListening();
                  setEngine((prev) => (prev === 'browser' ? 'ai' : 'browser'));
                  setStatusError(null);
                }}
                title={tr(
                  lang,
                  'Live Browser හෝ AI Smart හඬ මාදිලිය මාරු කරන්න',
                  'Switch between Live Browser Speech or AI Voice',
                  'நேரடி / AI குரல் முறையை மாற்று'
                )}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                  engine === 'ai'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>{engine === 'ai' ? 'AI Voice' : 'Live Voice'}</span>
              </button>
            )}
          </div>

          {/* Active target box indicator */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-2.5 py-2 space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">
                {tr(lang, 'තෝරාගත් කොටුව:', 'Target Box:', 'இலக்குப் பெட்டி:')}
              </span>
              <span className="font-bold text-purple-800 dark:text-purple-300 truncate max-w-[180px]">
                {activeFieldLabel ||
                  tr(lang, 'පෝරමයේ ඕනෑම කොටුවක් Click කරන්න', 'Click any input field first', 'ஏதேனும் பெட்டியை கிளிக் செய்க')}
              </span>
            </div>
            {(listening || transcribingAi || interimText) && (
              <div className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 min-h-[18px]">
                {transcribingAi
                  ? tr(lang, 'AI මගින් හඬ අකුරු බවට හරවමින්...', 'Converting voice to text...', 'உரையாக மாற்றுகிறது...')
                  : engine === 'ai' && listening
                    ? tr(
                        lang,
                        `පටිගත වෙමින්... ${recordSeconds}s (නැවැත්වීමට Stop ඔබන්න)`,
                        `Recording ${recordSeconds}s — click Stop to type`,
                        `பதிவு ${recordSeconds}s — நிறுத்த அழுத்தவும்`
                      )
                    : interimText ||
                      tr(lang, 'සවන් දෙමින් පවතී... දැන් කතා කරන්න.', 'Listening... speak clearly now.', 'கேட்கிறது... பேசுங்கள்.')}
              </div>
            )}
          </div>

          {statusError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 px-2.5 py-2 text-[11px] text-rose-800 dark:text-rose-200 font-medium">
              {statusError}
            </div>
          )}

          {/* Start / Stop Control */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={transcribingAi}
              onMouseDown={(e) => e.preventDefault()}
              onClick={toggleVoiceCapture}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs shadow-sm cursor-pointer disabled:opacity-60 ${
                listening
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-purple-700 hover:bg-purple-800 text-white'
              }`}
            >
              {transcribingAi ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : listening ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
              <span>
                {transcribingAi
                  ? tr(lang, 'සකසමින්...', 'Processing...', 'செயலாக்குகிறது...')
                  : listening
                    ? engine === 'ai'
                      ? tr(lang, 'නවතා ඇතුළත් කරන්න', 'Stop & Type', 'நிறுத்தி இடு')
                      : tr(lang, 'හඬ නවතන්න (Stop)', 'Stop Listening', 'நிறுத்து')
                    : tr(lang, 'කතා කරන්න (Start Voice)', 'Start Voice Input', 'பேசத் தொடங்கு')}
              </span>
            </button>
          </div>

          {/* Last Transcript Quick Copy / Clear */}
          {lastTranscript && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-2 space-y-1">
              <div className="flex items-center justify-between text-[10px] text-slate-500">
                <span>{tr(lang, 'අවසන් වරට හඳුනාගත් වචන:', 'Last recognized text:', 'கடைசியாக பதிவானது:')}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      if (activeFieldRef.current?.isConnected) {
                        insertTextIntoReactInput(activeFieldRef.current, lastTranscript);
                      }
                    }}
                    className="text-purple-700 dark:text-purple-300 font-bold hover:underline cursor-pointer"
                  >
                    {tr(lang, 'යළි දමන්න', 'Re-insert', 'மீண்டும் இடு')}
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      void navigator.clipboard?.writeText(lastTranscript);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="inline-flex items-center gap-0.5 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setLastTranscript('')}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-800 dark:text-slate-100 line-clamp-2">{lastTranscript}</p>
            </div>
          )}

          <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center">
            {tr(
              lang,
              'කෙටි මග: Laptop/Desktop හි Alt + V ඔබා Voice ආරම්භ/නවතන්න.',
              'Shortcut: Press Alt + V on Laptop/Desktop to start or stop voice typing.',
              'குறுக்குவழி: Alt + V அழுத்தி குரல் தட்டச்சைத் தொடங்கு/நிறுத்து.'
            )}
          </p>
        </div>
      )}

      {/* Floating Compact Mic Button (Always accessible over dashboard & all modals) */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (listening) {
            stopListening();
          } else {
            setExpanded((prev) => !prev);
          }
        }}
        title={tr(
          lang,
          'Laptop/Desktop හඬ මගින් දත්ත ඇතුළත් කිරීම (Alt + V)',
          'Voice Input for Laptop / Desktop (Alt + V)',
          'கணினி குரல் தட்டச்சு (Alt + V)'
        )}
        className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full shadow-xl border text-xs font-extrabold transition-all cursor-pointer ${
          listening
            ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-400 ring-4 ring-rose-500/30 animate-pulse'
            : expanded
              ? 'bg-slate-900 text-white border-purple-400 dark:bg-purple-800'
              : 'bg-purple-700 hover:bg-purple-800 text-white border-purple-400/70'
        }`}
      >
        {transcribingAi ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : listening ? (
          <MicOff className="w-4 h-4" />
        ) : (
          <Mic className="w-4 h-4" />
        )}
        <span className="hidden sm:inline">
          {transcribingAi
            ? tr(lang, 'හඬ සකසමින්...', 'Processing...', 'செயலாக்குகிறது...')
            : listening
              ? tr(lang, `සවන් දෙමින්... (${speechLocale === 'si-LK' ? 'සිං' : speechLocale === 'ta-LK' ? 'த' : 'EN'})`, 'Listening...', 'கேட்கிறது...')
              : tr(lang, 'හඬින් ලියන්න (Alt+V)', 'Voice Input', 'குரல் உள்ளீடு')}
        </span>
      </button>
    </div>,
    document.body
  );
};
